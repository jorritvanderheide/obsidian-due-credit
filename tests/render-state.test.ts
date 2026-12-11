import { describe, expect, it } from 'vitest';
import { answered, asking, citationProperties, delay, failed, NOT_RENDERED, outdated, PAUSE, RETRY, shownFor, toAsk } from '../src/core/render-state';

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
