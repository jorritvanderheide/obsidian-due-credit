import { describe, expect, it } from 'vitest';
import type { Entry } from 'obsidian-citation-core';
import { byline, orderWorks } from '../src/core/works';

const work = (key: string): Entry => ({ key, names: [], more: false, year: '', title: '' });

describe('byline', () => {
	const entry = (names: string[], more = false): Entry => ({ key: 'k', names, more, year: '2024', title: '' });

	it('says who and when, as a citation would', () => {
		expect(byline(entry(['Marsh']))).toBe('Marsh 2024');
		expect(byline(entry(['Marsh', 'Lee']))).toBe('Marsh and Lee 2024');
		expect(byline(entry(['Marsh', 'Lee', 'Okafor']))).toBe('Marsh et al. 2024');
		expect(byline(entry(['Marsh', 'Lee'], true))).toBe('Marsh et al. 2024');
		expect(byline(work('k'))).toBe('');
	});
});

describe('orderWorks', () => {
	it('offers the work whose key was typed first, then keys that start with it, then the best matches', () => {
		const found = [
			{ entry: work('marsh2024a'), score: 5 },
			{ entry: work('lee2020'), score: 9 },
			{ entry: work('marsh2024'), score: -3 },
			{ entry: work('marsh2024b'), score: 1 },
		];
		expect(orderWorks('Marsh2024', found).map((entry) => entry.key)).toEqual(['marsh2024', 'marsh2024a', 'marsh2024b', 'lee2020']);
	});
});
