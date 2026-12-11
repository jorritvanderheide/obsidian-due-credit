// When Show citations as they read asks pandoc again, for one note, and what
// the note shows meanwhile. An answer that's out of date stays on screen until
// a newer one comes, so a citation never flashes back to its link while pandoc
// runs: after a property changed, the bibliography was written again, or a
// setting changed.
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
