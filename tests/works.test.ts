import { describe, expect, it } from 'vitest';
import type { Entry } from 'obsidian-citation-core';
import { orderWorks } from '../src/core/works';

const work = (key: string): Entry => ({ key, names: [], more: false, year: '', title: '' });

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
