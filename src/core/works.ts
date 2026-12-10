// The order the works an `@` search found are offered in. Enter takes the
// first, so the first should be the one meant.
import type { Entry } from 'obsidian-citation-core';

/**
 * The works found, best first: the one whose key is what was typed, then
 * those whose key starts with it, then the rest by how well they matched.
 * Obsidian's search scores by where in the searched text the match falls, so
 * `@marsh2024` would otherwise offer `marsh2024a` first when its title is
 * shorter.
 */
export function orderWorks(query: string, found: readonly { entry: Entry; score: number }[]): Entry[] {
	const typed = query.toLowerCase();
	const rank = (entry: Entry) => {
		const key = entry.key.toLowerCase();
		return key === typed ? 0 : key.startsWith(typed) ? 1 : 2;
	};
	return [...found].sort((a, b) => rank(a.entry) - rank(b.entry) || b.score - a.score).map(({ entry }) => entry);
}
