// The core's filters and font, imported as esbuild imports them for main.js:
// `.lua` as text and `.ttf` as bytes, for the tests of Due Credit's own core,
// which import the shared one.
import { readFileSync } from 'fs';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		{
			name: 'bundled-files',
			enforce: 'pre',
			load(id) {
				if (id.endsWith('.lua')) return `export default ${JSON.stringify(readFileSync(id, 'utf8'))};`;
				if (id.endsWith('.ttf')) return `export default Uint8Array.from(atob(${JSON.stringify(readFileSync(id).toString('base64'))}), (c) => c.charCodeAt(0));`;
				return null;
			},
		},
	],
});
