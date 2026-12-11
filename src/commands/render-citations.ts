// The words for Show citations as they read: pandoc run on a note's links the
// way an export runs it, with the same filter, bibliography and style,
// citeproc included, and nothing written but its temporary folder. What goes
// in and how the answer is read is `core/citation-text.ts`, and when to ask
// again `core/render-state.ts`; this runs it, keeps the answers per note, and
// says when a note's answer changed.
import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import { homedir } from 'os';
import path, { join } from 'path';
import { debounce, FileSystemAdapter, Notice, parseYaml } from 'obsidian';
import { citingArgs, findOnPath, isFile, obsidianVault, pandocFor, prepare, propertyKey, readingArgs, withFiles, type Entry, type Pandoc } from 'obsidian-citation-core';
import { citationsDocument, shownCitations, type Shown } from '../core/citation-text';
import { exportInputs } from '../core/inputs';
import { answered, asking, citationProperties, delay, failed, NOT_RENDERED, outdated, shownFor, toAsk, type NoteRender } from '../core/render-state';
import { worksToSuggest } from './cite';
import type { Context } from '../context';

/** Where pandoc's path is set, for the core's messages. */
const SETTINGS = 'Settings → Due Credit';

/** A run that couldn't start for a reason the settings tab already shows, like a missing bibliography: the links stay links, without a notice. */
class NotNow extends Error {}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((text, i) => text === b[i]);

export class CitationRenderer {
	/** Each note's answers and what it last asked, by the note's path. */
	private readonly notes = new Map<string, NoteRender>();
	/** The timer that will ask pandoc, for each note waiting for typing to stop. */
	private readonly timers = new Map<string, number>();
	/** The run under way for each note, and for which links. */
	private readonly running = new Map<string, { written: readonly string[]; done: Promise<void> }>();
	/** Counts every run and every time all answers go out of date, so an answer pandoc gives late never replaces a newer one. */
	private runs = 0;
	private generation = 0;
	private readonly newest = new Map<string, number>();
	/** Each note's `csl` and `lang` when it was last rendered, as `citationProperties` gives them. */
	private readonly properties = new Map<string, string>();
	/** Each note's citation key as last seen, so a paper note that gets or changes one renders every note again. */
	private readonly keys = new Map<string, string | null>();
	private readonly listeners = new Set<(path: string | null, outdated: boolean) => void>();
	/** The pandoc found, for every run until a setting changes or a run fails. */
	private pandoc: Promise<Pandoc> | null = null;
	/** The bibliography as last read, and when, to notice a new auto-export. */
	private works: { entries: Entry[]; at: number } | null = null;
	/** Each failure told already, so a note isn't a stream of notices. */
	private readonly told = new Set<string>();

	constructor(private readonly host: Context) {}

	/** What each link shows now, and pandoc asked again, once typing stops, when that's out of date. */
	shown(path: string, written: string[]): (Shown | null)[] {
		this.checkBibliography();
		const render = this.notes.get(path) ?? NOT_RENDERED;
		if (toAsk(render, written, Date.now())) this.soon(path, written, delay(render));
		return shownFor(render, written);
	}

	/** What each link shows, waiting for pandoc when that's out of date, for Reading view, which draws once. */
	async shownWhenReady(path: string, written: string[]): Promise<(Shown | null)[]> {
		this.checkBibliography();
		const running = this.running.get(path);
		// Reading view asks once for each section of a note: they share one run.
		if (running !== undefined && same(running.written, written)) await running.done;
		// Asked again when that run was dropped, as when everything went out of date while it ran.
		if (toAsk(this.notes.get(path) ?? NOT_RENDERED, written, Date.now())) await this.render(path, written);
		return shownFor(this.notes.get(path) ?? NOT_RENDERED, written);
	}

	/** The bibliography's entry for a key, as last read, for what hovering over a citation says. */
	work(key: string): Entry | undefined {
		return this.works?.entries.find((entry) => entry.key === key);
	}

	/**
	 * Tell `listener` when a note draws again: by its path, or null for all of
	 * them, and whether because its answers went out of date, or a new one came.
	 */
	listen(listener: (path: string | null, outdated: boolean) => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	/** Every note's citation key as Obsidian has read it, so a later change to one is a change, and a first edit isn't. */
	learnKeys(notes: readonly { path: string; frontmatter: unknown }[]): void {
		for (const note of notes) this.keys.set(note.path, propertyKey(note.frontmatter, this.host.settings.keyProperty));
	}

	/** A setting changed: every answer goes out of date, once typing in the setting stops. */
	readonly settingsChanged = debounce(
		() => {
			this.pandoc = null;
			this.told.clear();
			this.outdateAll();
		},
		1000,
		true,
	);

	/**
	 * A note's properties changed. When its citation key changed, links to it
	 * may cite something else, and every note asks pandoc again. When its `csl`
	 * or `lang` changed, the note's own citations do.
	 */
	noteChanged(path: string, frontmatter: unknown): void {
		const key = propertyKey(frontmatter, this.host.settings.keyProperty);
		const before = this.keys.get(path) ?? null;
		this.keys.set(path, key);
		if (key !== before) {
			this.outdateAll();
			return;
		}
		const was = this.properties.get(path);
		const now = citationProperties(frontmatter);
		if (was !== undefined && was !== now) {
			this.properties.set(path, now);
			this.notes.set(path, outdated(this.notes.get(path) ?? NOT_RENDERED));
			// A run under way read the properties before they changed: its answer counts as older than the next run's.
			this.newest.set(path, this.runs + 1);
			this.tell(path, true);
		}
	}

	/** A note was renamed: what's known about it goes with it. */
	renamed(from: string, to: string): void {
		for (const map of [this.notes, this.keys, this.properties, this.newest] as Map<string, unknown>[]) {
			if (!map.has(from)) continue;
			map.set(to, map.get(from));
			map.delete(from);
		}
	}

	/** A note was deleted: what's known about it goes, and when it was a paper, every note asks pandoc again. */
	deleted(path: string): void {
		const key = this.keys.get(path) ?? null;
		for (const map of [this.notes, this.keys, this.properties, this.newest] as Map<string, unknown>[]) map.delete(path);
		if (key !== null) this.outdateAll();
	}

	/** Due Credit is turned off: no timer may start pandoc afterwards, and an answer still coming is dropped. */
	unload(): void {
		this.settingsChanged.cancel();
		for (const timer of this.timers.values()) window.clearTimeout(timer);
		this.timers.clear();
		this.generation++;
		this.listeners.clear();
	}

	/** Every note's answers go out of date, and stay on screen until the new ones come. */
	private outdateAll(): void {
		this.generation++;
		for (const timer of this.timers.values()) window.clearTimeout(timer);
		this.timers.clear();
		for (const [path, render] of this.notes) this.notes.set(path, outdated(render));
		this.tell(null, true);
	}

	private tell(path: string | null, outdated: boolean): void {
		for (const listener of this.listeners) listener(path, outdated);
	}

	/** Every two seconds at most, whether Better BibTeX wrote the bibliography again. */
	private checkBibliography(): void {
		if (this.works !== null && Date.now() - this.works.at < 2000) return;
		const before = this.works;
		this.works = { entries: before?.entries ?? [], at: Date.now() };
		void worksToSuggest(this.host).then((entries) => {
			this.works = { entries, at: Date.now() };
			// The same list while the file is unchanged, and an empty one for no file.
			if (before !== null && entries !== before.entries && !(entries.length === 0 && before.entries.length === 0)) this.outdateAll();
		});
	}

	/** Ask pandoc once `wait` has passed, and no sooner than typing stops. */
	private soon(path: string, written: string[], wait: number): void {
		this.notes.set(path, asking(this.notes.get(path) ?? NOT_RENDERED, written));
		const timer = this.timers.get(path);
		if (timer !== undefined) window.clearTimeout(timer);
		this.timers.set(
			path,
			window.setTimeout(() => {
				this.timers.delete(path);
				void this.render(path, written);
			}, wait),
		);
	}

	private render(path: string, written: string[]): Promise<void> {
		this.notes.set(path, asking(this.notes.get(path) ?? NOT_RENDERED, written));
		const done = this.run(path, written).finally(() => {
			if (this.running.get(path)?.done === done) this.running.delete(path);
		});
		this.running.set(path, { written, done });
		return done;
	}

	private async run(path: string, written: string[]): Promise<void> {
		const run = ++this.runs;
		const generation = this.generation;
		const frontmatter = this.frontmatterOf(path);
		let shown: (Shown | null)[] | null = null;
		try {
			shown = await this.make(path, written, frontmatter);
		} catch (error) {
			// Found again on the next try, which may find one installed since.
			this.pandoc = null;
			const message = error instanceof Error ? error.message : String(error);
			if (!(error instanceof NotNow) && !this.told.has(message)) {
				this.told.add(message);
				new Notice(`Due Credit can't show your citations as they read, so they show as links. ${message}`, 15000);
			}
		}
		// Everything went out of date while pandoc ran, or a later run has answered already.
		if (generation !== this.generation || run < (this.newest.get(path) ?? 0)) return;
		this.newest.set(path, run);
		const render = this.notes.get(path) ?? NOT_RENDERED;
		this.notes.set(path, shown === null ? failed(render, Date.now()) : answered(render, written, shown));
		this.properties.set(path, citationProperties(frontmatter));
		this.tell(path, false);
	}

	private frontmatterOf(path: string): unknown {
		const file = this.host.app.vault.getFileByPath(path);
		return file === null ? undefined : this.host.app.metadataCache.getFileCache(file)?.frontmatter;
	}

	/** Pandoc's words for each link, from the export's own steps. */
	private async make(notePath: string, written: string[], frontmatter: unknown): Promise<(Shown | null)[]> {
		const none = written.map(() => null);
		if (written.length === 0) return none;
		const { app, settings } = this.host;
		const adapter = app.vault.adapter;
		if (!(adapter instanceof FileSystemAdapter)) return none;
		const vault = adapter.getBasePath();

		// The note's own csl property wins, as it does for an export. Your
		// Pandoc arguments don't come along: a run here is a citation's words,
		// not a document.
		const where = {
			vault,
			home: homedir(),
			exists: existsSync,
			onPath: (name: string) => findOnPath(name, process.env, path, isFile, process.platform),
		};
		const inputs = exportInputs('md', { ...settings, extraArgs: '' }, frontmatter, where);
		if ('problem' in inputs) {
			// The settings tab says what's wrong with a setting. What's wrong with
			// this note's own csl, nothing else says.
			const settingsAlone = exportInputs('md', { ...settings, extraArgs: '' }, undefined, where);
			throw 'problem' in settingsAlone ? new NotNow(inputs.problem) : new Error(inputs.problem);
		}
		if (inputs.bibliography === null) return none;

		this.pandoc ??= pandocFor(settings.pandocPath, vault, SETTINGS);
		let pandoc: Pandoc;
		try {
			pandoc = await this.pandoc;
		} catch (error) {
			// No pandoc, or one too old: the settings tab says so.
			throw new NotNow(error instanceof Error ? error.message : String(error));
		}
		const lookup = obsidianVault({ metadataCache: app.metadataCache, adapter }, notePath, (yaml) => parseYaml(yaml) as unknown);
		const lang = (frontmatter as { lang?: unknown } | null | undefined)?.lang;
		const prepared = prepare(citationsDocument(written), lookup, {
			keyProperty: settings.keyProperty,
			title: false,
			// Only what changes a citation's words: the note's language.
			metadata: () => ({ ...(typeof lang === 'string' ? { lang } : {}), 'suppress-bibliography': true }),
		});
		const keys = (await worksToSuggest(this.host)).map((entry) => entry.key);

		return withFiles(
			{ ...prepared, bibliographyKeys: keys },
			{},
			async (files) => {
				const output = join(files.folder, 'shown.json');
				const reading = { ...files, bibliography: inputs.bibliography, resourcePath: vault, hardLineBreaks: false };
				await pandoc.run([...readingArgs(reading), ...citingArgs({ afterCiteproc: files.afterCiteproc, csl: inputs.csl }), '--to=json', `--output=${output}`], prepared.markdown);
				return shownCitations(JSON.parse(await readFile(output, 'utf8')) as unknown, written.length) ?? none;
			},
			// No PDF here, and no font to write for one at every pause in typing.
			{ fonts: false },
		);
	}
}
