{
  description = "Due Credit Obsidian plugin";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs =
    {
      self,
      nixpkgs,
      flake-utils,
      ...
    }:
    flake-utils.lib.eachDefaultSystem (
      system:
      let
        pkgs = import nixpkgs { inherit system; };
        package = builtins.fromJSON (builtins.readFile ./package.json);
      in
      {
        packages.default = pkgs.buildNpmPackage {
          # Both from package.json, so a rename or a release cannot leave them behind.
          pname = package.name;
          inherit (package) version;
          src = ./.;
          # Update with: nix run nixpkgs#prefetch-npm-deps -- package-lock.json
          npmDepsHash = "sha256-TgEpc0Jm3bvx4MA3tp6OYtoPv5fzMDRNHPkCTPj0EGc=";
          nodejs = pkgs.nodejs_24;
          # Pandoc for the tests of Due Credit's own core that run it: the
          # refused options against pandoc's own list, and --dump-args.
          nativeCheckInputs = [ pkgs.pandoc ];
          # The lint and the tests run with the build, so nix flake check is the
          # whole check.
          doCheck = true;
          checkPhase = ''
            runHook preCheck
            npm run lint
            npm test
            runHook postCheck
          '';
          # npm writes to its cache while it installs the core, a git dependency.
          makeCacheWritable = true;
          installPhase = ''
            mkdir -p $out
            cp main.js manifest.json $out/
          '';
        };

        # CI runs nix flake check, which builds this, so npmDepsHash can't fall
        # behind package-lock.json unnoticed. The shared core's own checks run in
        # the core, before the version this plugin pins is tagged; the tests of
        # Due Credit's own core run here.
        checks.default = self.packages.${system}.default;

        devShells.default = pkgs.mkShell {
          buildInputs = [
            pkgs.nodejs_24
            pkgs.pandoc
          ];
        };
      }
    );
}
