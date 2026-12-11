// The core's filters and font, bundled as text and bytes by esbuild: see
// `loader` in esbuild.config.mjs. Declared here because the core's own
// declarations are not part of what this plugin imports from it.
declare module '*.lua' {
	const source: string;
	export default source;
}

declare module '*.ttf' {
	const bytes: Uint8Array;
	export default bytes;
}

// Provided by Obsidian's Electron at runtime. Only what is used here: the save
// dialog through `remote`, which is how Obsidian's own PDF export asks, and
// where the system keeps your Documents folder.
declare module 'electron' {
	export const shell: {
		openPath(path: string): Promise<string>;
		showItemInFolder(path: string): void;
	};
	export const remote: {
		app: { getPath(name: 'documents'): string };
		dialog: {
			showOpenDialog(options: {
				title?: string;
				defaultPath?: string;
				filters?: { name: string; extensions: string[] }[];
				properties?: string[];
			}): Promise<{ canceled: boolean; filePaths: string[] }>;
			showSaveDialog(options: {
				defaultPath?: string;
				filters?: { name: string; extensions: string[] }[];
				properties?: string[];
			}): Promise<{ canceled: boolean; filePath?: string }>;
		};
	};
}
