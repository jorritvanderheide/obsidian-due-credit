// FAQ.md quotes the plugin's messages, in headings like
// `### "Couldn't find pandoc at "…". Check the path in …"`. This test checks that
// every such heading is still a message the code can produce. A heading that
// fails here quotes words the code no longer says: change the FAQ heading and
// the message in the code together, in the same change.
//
// How a heading matches. A heading quoted whole, `### "…"`, holds one message,
// or two joined by `" or "` or `": "` (a title and its message). Every string
// and template literal in the sources is read whole with TypeScript, so a
// literal inside another one counts only as part of it, and a `${…}` in
// one is filled in where the code says what it holds: a constant, a property of
// a constant object, a conditional between strings, a string-literal type, or
// an entry in HOLES below. Anything else stays a hole. A heading matches a
// literal when its words are the literal's words from the start: a hole in the
// literal only matches a "…" in the heading, a "…" in the heading matches
// anything, and the literal may go on after the heading ends between words.

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// ---- What differs between the six plugins ----

/** Where the messages are written, relative to the repository. */
const SOURCES = ['src', 'node_modules/obsidian-citation-core/src'];

/**
 * What a hole holds when only the running plugin knows, by its source text:
 * the name and settings path Due Credit hands the core.
 */
const HOLES: Record<string, string> = { plugin: 'Due Credit', settings: 'Settings → Due Credit' };

// ---- The same in all six from here ----

const HOLE = '\u0000';
const LIMIT = 256;

const roots = SOURCES.flatMap((dir) => ts.sys.readDirectory(dir, ['.ts']));
const program = ts.createProgram(roots, { noEmit: true, skipLibCheck: true, strict: true, target: ts.ScriptTarget.ES2021, moduleResolution: ts.ModuleResolutionKind.Node10 });
const checker = program.getTypeChecker();

/** The initializer of a `const`, when `node` names one. */
function constant(node: ts.Expression): ts.Expression | undefined {
	const symbol = checker.getSymbolAtLocation(node);
	const declaration = (symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol)?.valueDeclaration;
	if (!declaration || !ts.isVariableDeclaration(declaration) || !(ts.getCombinedNodeFlags(declaration) & ts.NodeFlags.Const)) return undefined;
	return declaration.initializer;
}

/** Every text `node` can be, with `HOLE` where the code doesn't say. */
function texts(node: ts.Expression, depth = 0): string[] {
	if (depth > 8) return [HOLE];
	if (ts.isStringLiteralLike(node)) return [node.text];
	if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) return texts(node.expression, depth);
	if (ts.isConditionalExpression(node)) return [...texts(node.whenTrue, depth + 1), ...texts(node.whenFalse, depth + 1)];
	const join = (parts: string[][]) => parts.reduce((all, part) => all.flatMap((a) => part.map((b) => a + b)).slice(0, LIMIT), ['']);
	if (ts.isTemplateExpression(node)) return join([[node.head.text], ...node.templateSpans.flatMap((span) => [texts(span.expression, depth + 1), [span.literal.text]])]);
	if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) return join([texts(node.left, depth + 1), texts(node.right, depth + 1)]);
	const held = HOLES[node.getText()];
	if (held !== undefined) return [held];
	const type = checker.getTypeAtLocation(node);
	const types = type.isUnion() ? type.types : [type];
	if (types.every((t) => t.isStringLiteral())) return types.map((t) => t.value);
	const initializer = ts.isIdentifier(node) ? constant(node) : undefined;
	if (initializer) return texts(initializer, depth + 1);
	if (ts.isPropertyAccessExpression(node)) {
		const object = constant(node.expression);
		const property = object && ts.isObjectLiteralExpression(object) ? object.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === node.name.text) : undefined;
		if (property && ts.isPropertyAssignment(property)) return texts(property.initializer, depth + 1);
	}
	return [HOLE];
}

const literals = new Set<string>();
for (const file of program.getSourceFiles()) {
	if (!roots.some((root) => file.fileName.endsWith(root))) continue;
	const visit = (node: ts.Node) => {
		if (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node) || (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken)) {
			for (const text of texts(node)) literals.add(text.replace(/\s+/g, ' '));
			return;
		}
		ts.forEachChild(node, visit);
	};
	visit(file);
}

const messages = [...(ts.sys.readFile('FAQ.md') ?? '').matchAll(/^### "(.*)"\s*$/gm)].flatMap((match) => match[1]!.split(/"(?: or |: )"/));

/** The literals `heading` could be: its words from the start, holes only under a "…". */
function pattern(heading: string): RegExp {
	const words = heading.split('…').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s\\S]*');
	return new RegExp(`^${words}(?:[^\\p{L}\\p{N}\\0][\\s\\S]*)?$`, 'u');
}

describe('FAQ.md', () => {
	it('quotes messages', () => {
		expect(messages.length).toBeGreaterThan(0);
	});

	it.each(messages)('quotes "%s"', (message) => {
		const matches = pattern(message);
		expect([...literals].some((literal) => matches.test(literal)), `FAQ.md quotes "${message}", and no message in the code reads like that. Change the heading and the message together.`).toBe(true);
	});
});
