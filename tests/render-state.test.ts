import { describe, expect, it } from 'vitest';
import { answered, asking, citationProperties, CitationRuns, delay, failed, NOT_RENDERED, outdated, PAUSE, RETRY, shownFor, toAsk } from '../src/core/render-state';

const a = { text: '(A, 2024)', key: 'a', footnote: false };
const a2 = { text: '(A, 2024, p. 4)', key: 'a', footnote: false };

describe('toAsk', () => {
	it('asks about a note with no answer, and not again while that is under way', () => {
		expect(toAsk(NOT_RENDERED, ['[[a]]'], 0)).toBe(true);
		expect(toAsk(asking(NOT_RENDERED, ['[[a]]']), ['[[a]]'], 0)).toBe(false);
	});

	it('asks again when the links change, and not when they are as answered', () => {
		const done = answered(asking(NOT_RENDERED, ['[[a]]']), ['[[a]]'], [a]);
		expect(toAsk(done, ['[[a]]'], 0)).toBe(false);
		expect(toAsk(done, ['[[a|a, p. 4]]'], 0)).toBe(true);
	});

	it('asks again once the answer is out of date, as after a property changed', () => {
		const done = answered(asking(NOT_RENDERED, ['[[a]]']), ['[[a]]'], [a]);
		expect(toAsk(outdated(done), ['[[a]]'], 0)).toBe(true);
		expect(toAsk(asking(outdated(done), ['[[a]]']), ['[[a]]'], 0)).toBe(false);
	});

	it('asks again after a failure only once RETRY has passed', () => {
		const broken = failed(asking(NOT_RENDERED, ['[[a]]']), 1000);
		expect(toAsk(broken, ['[[a]]'], 1000 + RETRY)).toBe(false);
		expect(toAsk(broken, ['[[a]]'], 1001 + RETRY)).toBe(true);
	});

	it('keeps an answer for two ways the links are written, so two views of one note do not take turns asking', () => {
		let render = answered(asking(NOT_RENDERED, ['[[a]]']), ['[[a]]'], [a]);
		render = answered(asking(render, ['[[a|a, p. 4]]']), ['[[a|a, p. 4]]'], [a2]);
		expect(toAsk(render, ['[[a]]'], 0)).toBe(false);
		expect(toAsk(render, ['[[a|a, p. 4]]'], 0)).toBe(false);
	});
});

describe('shownFor', () => {
	it('keeps showing an out-of-date answer until a newer one comes', () => {
		const done = answered(NOT_RENDERED, ['[[a]]'], [a]);
		expect(shownFor(outdated(done), ['[[a]]'])).toEqual([a]);
		expect(shownFor(failed(outdated(done), 0), ['[[a]]'])).toEqual([a]);
	});

	it('shows the answer for exactly these links, or the newest one link by link', () => {
		let render = answered(NOT_RENDERED, ['[[a]]'], [a]);
		render = answered(render, ['[[a|a, p. 4]]'], [a2]);
		expect(shownFor(render, ['[[a]]'])).toEqual([a]);
		expect(shownFor(render, ['[[b]]', '[[a|a, p. 4]]'])).toEqual([null, a2]);
	});
});

describe('delay', () => {
	it('asks at once for a note with nothing to show, and waits for typing to stop otherwise', () => {
		expect(delay(NOT_RENDERED)).toBe(0);
		expect(delay(answered(NOT_RENDERED, ['[[a]]'], [a]))).toBe(PAUSE);
	});
});

describe('citationProperties', () => {
	it('changes with the style and the language, and not with any other property', () => {
		const before = citationProperties({ csl: 'apa', lang: 'en-GB', modified: '2026-12-11' });
		expect(citationProperties({ csl: 'apa', lang: 'en-GB', modified: '2026-12-12' })).toBe(before);
		expect(citationProperties({ csl: 'mla', lang: 'en-GB' })).not.toBe(before);
		expect(citationProperties({ csl: 'apa', lang: 'nl' })).not.toBe(before);
		expect(citationProperties(null)).toBe(citationProperties({}));
	});
});

describe('CitationRuns', () => {
	const links = ['[[a]]'];
	const csl = (style: string) => citationProperties({ csl: style });
	const entry = (key: string) => ({ key, names: ['A'], more: false, year: '2024', title: 'T' });

	it('takes an answer and shows it, and asks no more', () => {
		const runs = new CitationRuns();
		expect(runs.toAsk('n.md', links, 0)).toBe(true);
		const ticket = runs.start('n.md', links);
		expect(runs.toAsk('n.md', links, 0)).toBe(false);
		expect(runs.finish(ticket, links, [a], csl('apa'), 0)).toBe(true);
		expect(runs.shownFor('n.md', links)).toEqual([a]);
		expect(runs.toAsk('n.md', links, 0)).toBe(false);
	});

	it('drops an answer that comes after everything went out of date, keeps the old one on screen, and asks again', () => {
		const runs = new CitationRuns();
		runs.finish(runs.start('n.md', links), links, [a], csl('apa'), 0);
		const late = runs.start('n.md', ['[[a|a, p. 4]]']);
		runs.outdateAll();
		expect(runs.finish(late, ['[[a|a, p. 4]]'], [a2], csl('apa'), 0)).toBe(false);
		expect(runs.shownFor('n.md', links)).toEqual([a]);
		// Reading view waited for that run: it has to ask again.
		expect(runs.toAsk('n.md', links, 0)).toBe(true);
	});

	it('drops an answer from a run that started before a later one that answered first', () => {
		const runs = new CitationRuns();
		const first = runs.start('n.md', links);
		const second = runs.start('n.md', ['[[a|a, p. 4]]']);
		expect(runs.finish(second, ['[[a|a, p. 4]]'], [a2], csl('apa'), 0)).toBe(true);
		expect(runs.finish(first, links, [a], csl('apa'), 0)).toBe(false);
	});

	it("drops a run that read the note's style before it changed", () => {
		const runs = new CitationRuns();
		runs.finish(runs.start('n.md', links), links, [a], csl('apa'), 0);
		const during = runs.start('n.md', links);
		expect(runs.noteChanged('n.md', { csl: 'mla' }, 'citekey')).toBe('note');
		expect(runs.finish(during, links, [a], csl('apa'), 0)).toBe(false);
		expect(runs.toAsk('n.md', links, 0)).toBe(true);
		expect(runs.finish(runs.start('n.md', links), links, [a2], csl('mla'), 0)).toBe(true);
		expect(runs.shownFor('n.md', links)).toEqual([a2]);
	});

	it('ignores a change to any other property, and a first edit of a paper note it already knows', () => {
		const runs = new CitationRuns();
		runs.learnKeys([{ path: 'p.md', frontmatter: { citekey: 'a' } }], 'citekey');
		runs.finish(runs.start('n.md', links), links, [a], csl('apa'), 0);
		expect(runs.noteChanged('n.md', { csl: 'apa', modified: 'today' }, 'citekey')).toBeNull();
		expect(runs.noteChanged('p.md', { citekey: 'a', modified: 'today' }, 'citekey')).toBeNull();
		expect(runs.toAsk('n.md', links, 0)).toBe(false);
	});

	it("puts every answer out of date when a paper note's key changes", () => {
		const runs = new CitationRuns();
		runs.learnKeys([{ path: 'p.md', frontmatter: { citekey: 'a' } }], 'citekey');
		runs.finish(runs.start('n.md', links), links, [a], csl('apa'), 0);
		expect(runs.noteChanged('p.md', { citekey: 'b' }, 'citekey')).toBe('all');
		expect(runs.toAsk('n.md', links, 0)).toBe(true);
		expect(runs.shownFor('n.md', links)).toEqual([a]);
	});

	it('notices Better BibTeX writing the bibliography again, and not the same list or a first read', () => {
		const runs = new CitationRuns();
		const first = [entry('a')];
		expect(runs.bibliographyRead(first)).toBe(false);
		expect(runs.bibliographyRead(first)).toBe(false);
		expect(runs.bibliographyRead([])).toBe(true);
		expect(runs.bibliographyRead([])).toBe(false);
		expect(runs.work('a')).toBeUndefined();
		runs.bibliographyRead(first);
		expect(runs.work('a')).toEqual(first[0]);
	});

	it('asks again for every note once the bibliography changed', () => {
		const runs = new CitationRuns();
		runs.bibliographyRead([entry('a')]);
		runs.finish(runs.start('n.md', links), links, [a], csl('apa'), 0);
		expect(runs.toAsk('n.md', links, 0)).toBe(false);
		expect(runs.bibliographyRead([entry('a'), entry('b')])).toBe(true);
		expect(runs.toAsk('n.md', links, 0)).toBe(true);
		expect(runs.shownFor('n.md', links)).toEqual([a]);
	});

	it('keeps what it knows about a renamed note, and puts everything out of date when a paper note is deleted', () => {
		const runs = new CitationRuns();
		runs.learnKeys([{ path: 'p.md', frontmatter: { citekey: 'a' } }, { path: 'q.md', frontmatter: {} }], 'citekey');
		runs.finish(runs.start('n.md', links), links, [a], csl('apa'), 0);
		runs.renamed('n.md', 'm.md');
		expect(runs.shownFor('m.md', links)).toEqual([a]);
		expect(runs.toAsk('m.md', links, 0)).toBe(false);
		expect(runs.deleted('q.md')).toBe(false);
		expect(runs.deleted('p.md')).toBe(true);
		expect(runs.toAsk('m.md', links, 0)).toBe(true);
	});

	it('drops every answer still coming once Due Credit is turned off', () => {
		const runs = new CitationRuns();
		const ticket = runs.start('n.md', links);
		runs.unload();
		expect(runs.finish(ticket, links, [a], csl('apa'), 0)).toBe(false);
	});

	it('asks again after a failure only once RETRY has passed, showing what it showed meanwhile', () => {
		const runs = new CitationRuns();
		runs.finish(runs.start('n.md', links), links, [a], csl('apa'), 0);
		runs.outdateAll();
		runs.finish(runs.start('n.md', links), links, null, csl('apa'), 1000);
		expect(runs.shownFor('n.md', links)).toEqual([a]);
		expect(runs.toAsk('n.md', links, 1000 + RETRY)).toBe(false);
		expect(runs.toAsk('n.md', links, 1001 + RETRY)).toBe(true);
		expect(runs.delay('n.md')).toBe(PAUSE);
	});
});

describe('needsAnswer', () => {
	const links = ['[[a]]'];
	const csl = citationProperties({ csl: 'apa' });

	it('waits for pandoc when it was asked and has not answered yet, which toAsk does not', () => {
		const runs = new CitationRuns();
		runs.asking('n.md', links);
		expect(runs.toAsk('n.md', links, 0)).toBe(false);
		expect(runs.needsAnswer('n.md', links, 0)).toBe(true);
	});

	it('does not wait once the answer is up to date, nor while a failure is recent', () => {
		const runs = new CitationRuns();
		runs.finish(runs.start('n.md', links), links, [a], csl, 0);
		expect(runs.needsAnswer('n.md', links, 0)).toBe(false);
		runs.outdateAll();
		expect(runs.needsAnswer('n.md', links, 0)).toBe(true);
		runs.finish(runs.start('n.md', links), links, null, csl, 1000);
		expect(runs.needsAnswer('n.md', links, 1000 + RETRY)).toBe(false);
		expect(runs.needsAnswer('n.md', links, 1001 + RETRY)).toBe(true);
	});
});
