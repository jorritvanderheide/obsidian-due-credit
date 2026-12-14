// The works Insert citation and the `@` suggestions offer: how each is named,
// and the order an `@` search found them in. Enter takes the first, so the
// first should be the one meant.
import type { Entry } from 'obsidian-citation-core';

/** Who and when, as a citation would say it: "Marsh 2024", "Marsh and Lee 2024", "Marsh et al. 2024". */
export function byline(entry: Entry): string {
	const [first, second] = entry.names;
	const who =
		first === undefined ? '' : entry.more || entry.names.length > 2 ? `${first} et al.` : second === undefined ? first : `${first} and ${second}`;
	return [who, entry.year].filter(Boolean).join(' ');
}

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
