// When Show citations as they read asks pandoc again, for one note, and what
// the note shows meanwhile. An answer that's out of date stays on screen until
// a newer one comes, so a citation never flashes back to its link while pandoc
// runs: after a property changed, the bibliography was written again, or a
// setting changed.
import { propertyKey, type Entry } from 'obsidian-citation-core';
import { shownNow, type Shown } from './citation-text';

/** How long typing has to stop before pandoc runs again, in milliseconds. */
export const PAUSE = 500;

/** How long after pandoc failed it's tried again, in milliseconds: it may have been installed, or a file put back. */
export const RETRY = 30_000;

/** How many answers a note keeps: Live Preview's text and Reading view's can differ until the note is saved, and each keeps its own. */
const KEPT = 3;

/** What pandoc made of a note's links, as they were written then, and whether it's still up to date. */
export interface Answer {
	written: readonly string[];
	shown: readonly (Shown | null)[];
	fresh: boolean;
}

/** One note's answers, newest first, the links pandoc was last asked about, and when it last failed. */
export interface NoteRender {
	answers: readonly Answer[];
	/** The links pandoc was last asked about, answered or not, or null once that answer would be out of date. */
	asked: readonly string[] | null;
	failedAt: number | null;
}

export const NOT_RENDERED: NoteRender = { answers: [], asked: null, failedAt: null };

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((text, i) => text === b[i]);

/** Whether pandoc should be asked about these links: no answer for them is up to date, and they haven't been asked about, or that failed a while ago. */
export function toAsk(render: NoteRender, written: readonly string[], now: number): boolean {
	if (render.answers.some((answer) => answer.fresh && same(answer.written, written))) return false;
	const retry = render.failedAt !== null && now - render.failedAt > RETRY;
	return render.asked === null || !same(render.asked, written) || retry;
}

/**
 * Whether something that draws once, as Reading view or a drawn table or
 * callout, has to wait for pandoc: no answer for these links is up to date,
 * even when pandoc was asked already and hasn't answered. Not while a failure
 * is recent, which waits for `RETRY`.
 */
export function needsAnswer(render: NoteRender, written: readonly string[], now: number): boolean {
	if (render.answers.some((answer) => answer.fresh && same(answer.written, written))) return false;
	const failedHere = render.failedAt !== null && render.asked !== null && same(render.asked, written) && now - render.failedAt <= RETRY;
	return !failedHere;
}

/** How long to wait before asking: at once for a note with nothing to show yet, otherwise until typing stops. */
export function delay(render: NoteRender): number {
	return render.answers.length === 0 ? 0 : PAUSE;
}

/** The note once pandoc has been asked about these links. */
export function asking(render: NoteRender, written: readonly string[]): NoteRender {
	return { ...render, asked: written };
}

/** The note with pandoc's answer for these links, kept with the latest others. */
export function answered(render: NoteRender, written: readonly string[], shown: readonly (Shown | null)[]): NoteRender {
	const others = render.answers.filter((answer) => !same(answer.written, written));
	return { answers: [{ written, shown, fresh: true }, ...others].slice(0, KEPT), asked: render.asked, failedAt: null };
}

/** The note after pandoc failed: what it showed stays, and pandoc is asked again after `RETRY`. */
export function failed(render: NoteRender, now: number): NoteRender {
	return { ...render, failedAt: now };
}

/** The note once its answers are out of date: they stay on screen, and pandoc is asked again. */
export function outdated(render: NoteRender): NoteRender {
	return { answers: render.answers.map((answer) => ({ ...answer, fresh: false })), asked: null, failedAt: null };
}

/** What each link shows now: from the answer for exactly these links when there is one, otherwise the newest, link by link. */
export function shownFor(render: NoteRender, written: readonly string[]): (Shown | null)[] {
	const exact = render.answers.find((answer) => same(answer.written, written));
	return shownNow(exact ?? render.answers[0], written);
}

/**
 * A note's properties that change its citations' words, in one string to
 * compare: its own style, `csl`, and its language, `lang`. A change to any
 * other, like a date another plugin keeps up to date, doesn't ask pandoc again.
 */
export function citationProperties(frontmatter: unknown): string {
	const properties = frontmatter !== null && typeof frontmatter === 'object' ? (frontmatter as Record<string, unknown>) : {};
	return JSON.stringify([properties.csl ?? null, properties.lang ?? null]);
}

/** A pandoc run under way for a note, to tell whether its answer still counts when it comes. */
export interface Ticket {
	path: string;
	run: number;
	generation: number;
}

/** What a change to a note's properties put out of date: every note's answers, the note's own, or nothing. */
export type Outdated = 'all' | 'note' | null;

/**
 * Every note's answers, and what decides whether a new one counts: pandoc
 * runs take a while, and what they were asked can go out of date meanwhile.
 * No timers, files or pandoc here, so every case can be tested: the caller
 * starts a run with `start`, gives its answer to `finish`, and tells this what
 * changed in the vault.
 */
export class CitationRuns {
	private readonly notes = new Map<string, NoteRender>();
	/** Counts every run, and every time all answers go out of date. */
	private runs = 0;
	private generation = 0;
	/** The newest run whose answer counts, for each note: one that started earlier and answers later doesn't. */
	private readonly newest = new Map<string, number>();
	/** Each note's `csl` and `lang` when it was last answered, as `citationProperties` gives them. */
	private readonly properties = new Map<string, string>();
	/** Each note's citation key as last seen, so a paper note that gets or changes one puts every answer out of date. */
	private readonly keys = new Map<string, string | null>();
	/** The bibliography as last read, or null before the first read. */
	private works: readonly Entry[] | null = null;

	/** Whether pandoc should be asked about these links of the note now. */
	toAsk(path: string, written: readonly string[], now: number): boolean {
		return toAsk(this.render(path), written, now);
	}

	/** Whether something that draws once has to wait for pandoc. */
	needsAnswer(path: string, written: readonly string[], now: number): boolean {
		return needsAnswer(this.render(path), written, now);
	}

	/** How long to wait before asking. */
	delay(path: string): number {
		return delay(this.render(path));
	}

	/** What each link shows now. */
	shownFor(path: string, written: readonly string[]): (Shown | null)[] {
		return shownFor(this.render(path), written);
	}

	/** Pandoc is to be asked about these links, now or once typing stops: not again meanwhile. */
	asking(path: string, written: readonly string[]): void {
		this.notes.set(path, asking(this.render(path), written));
	}

	/** A run starts. */
	start(path: string, written: readonly string[]): Ticket {
		this.asking(path, written);
		return { path, run: ++this.runs, generation: this.generation };
	}

	/**
	 * A run's answer, or null when it failed, and the note's properties as the
	 * run read them. Whether it counts: not when everything went out of date
	 * while it ran, or a run that started later has answered already.
	 */
	finish(ticket: Ticket, written: readonly string[], shown: readonly (Shown | null)[] | null, properties: string, now: number): boolean {
		const { path, run, generation } = ticket;
		if (generation !== this.generation || run < (this.newest.get(path) ?? 0)) return false;
		this.newest.set(path, run);
		const render = this.render(path);
		this.notes.set(path, shown === null ? failed(render, now) : answered(render, written, shown));
		this.properties.set(path, properties);
		return true;
	}

	/** Every note's answers go out of date, and stay on screen until new ones come. A run under way no longer counts. */
	outdateAll(): void {
		this.generation++;
		for (const [path, render] of this.notes) this.notes.set(path, outdated(render));
	}

	/** Every note's citation key as Obsidian has read it, so a later change to one is a change, and a first edit isn't. */
	learnKeys(notes: readonly { path: string; frontmatter: unknown }[], keyProperty: string): void {
		for (const note of notes) this.keys.set(note.path, propertyKey(note.frontmatter, keyProperty));
	}

	/**
	 * A note's properties changed. When its citation key changed, links to it
	 * may cite something else, and every note's answers go out of date. When
	 * its `csl` or `lang` changed, its own do, and a run under way for it no
	 * longer counts, since it read them before the change.
	 */
	noteChanged(path: string, frontmatter: unknown, keyProperty: string): Outdated {
		const key = propertyKey(frontmatter, keyProperty);
		const before = this.keys.get(path) ?? null;
		this.keys.set(path, key);
		if (key !== before) {
			this.outdateAll();
			return 'all';
		}
		const was = this.properties.get(path);
		const now = citationProperties(frontmatter);
		if (was === undefined || was === now) return null;
		this.properties.set(path, now);
		this.notes.set(path, outdated(this.render(path)));
		this.newest.set(path, this.runs + 1);
		return 'note';
	}

	/**
	 * The bibliography was read, as it is every few seconds: whether every
	 * answer went out of date, because Better BibTeX wrote it again. The first
	 * read changes nothing, nor does the same list, which the reader keeps while
	 * the file is unchanged, nor an empty one after an empty one.
	 */
	bibliographyRead(entries: readonly Entry[]): boolean {
		const before = this.works;
		this.works = entries;
		if (before === null || entries === before || (entries.length === 0 && before.length === 0)) return false;
		this.outdateAll();
		return true;
	}

	/** The bibliography's entry for a key, as last read. */
	work(key: string): Entry | undefined {
		return this.works?.find((entry) => entry.key === key);
	}

	/** A note was renamed: what's known about it goes with it. */
	renamed(from: string, to: string): void {
		for (const map of this.byNote()) {
			if (!map.has(from)) continue;
			map.set(to, map.get(from));
			map.delete(from);
		}
	}

	/** A note was deleted: what's known about it goes. When it was a paper note, every answer goes out of date, and this says so. */
	deleted(path: string): boolean {
		const key = this.keys.get(path) ?? null;
		for (const map of this.byNote()) map.delete(path);
		if (key === null) return false;
		this.outdateAll();
		return true;
	}

	/** Due Credit is turned off: an answer still coming no longer counts. */
	unload(): void {
		this.generation++;
	}

	private render(path: string): NoteRender {
		return this.notes.get(path) ?? NOT_RENDERED;
	}

	private byNote(): Map<string, unknown>[] {
		return [this.notes, this.keys, this.properties, this.newest];
	}
}
