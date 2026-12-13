// The words for Show citations as they read: pandoc run on a note's links the
// way an export runs it, with the same filter, bibliography and style,
// citeproc included, and nothing written but its temporary folder. What goes
// in and how the answer is read is `core/citation-text.ts`, and which answer
// counts and when to ask again `CitationRuns` in `core/render-state.ts`. This
// runs pandoc, keeps the timers, and tells the editors and Reading view when
// to draw again.
import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import { homedir } from 'os';
import path, { join } from 'path';
import { debounce, FileSystemAdapter, Notice, parseYaml } from 'obsidian';
import { citingArgs, findOnPath, isFile, obsidianVault, pandocFor, prepare, readingArgs, withFiles, type Entry, type Pandoc } from 'obsidian-citation-core';
import { citationMetadata, citationsDocument, shownCitations, type Shown } from '../core/citation-text';
import { citationInputs } from '../core/inputs';
import { citationProperties, CitationRuns } from '../core/render-state';
import { worksToSuggest } from './cite';
import type { Context } from '../context';

/** Where pandoc's path is set, for the core's messages. */
const SETTINGS = 'Settings → Due Credit';

/** How often the bibliography is read again at most, in milliseconds, to notice a new auto-export. */
const BIBLIOGRAPHY_EVERY = 2000;

/** A run that couldn't start for a reason the settings tab already shows, like a missing bibliography: the links stay links, without a notice. */
class NotNow extends Error {}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((text, i) => text === b[i]);

export class CitationRenderer {
	private readonly runs = new CitationRuns();
	/** The timer that will ask pandoc, for each note waiting for typing to stop. */
	private readonly timers = new Map<string, number>();
	/** The run under way for each note, and for which links, for Reading view's sections to share. */
	private readonly running = new Map<string, { written: readonly string[]; done: Promise<void> }>();
	private readonly listeners = new Set<(path: string | null, outdated: boolean) => void>();
	/** The pandoc found, for every run until a setting changes or a run fails. */
	private pandoc: Promise<Pandoc> | null = null;
	/** When the bibliography was last read. */
	private bibliographyAt = -Infinity;
	/** Each failure told already, so a note isn't a stream of notices. */
	private readonly told = new Set<string>();

	constructor(private readonly host: Context) {}

	/** What each link shows now, and pandoc asked again, once typing stops, when that's out of date. */
	shown(path: string, written: string[]): (Shown | null)[] {
		this.checkBibliography();
		if (this.runs.toAsk(path, written, Date.now())) this.soon(path, written, this.runs.delay(path));
		return this.runs.shownFor(path, written);
	}

	/** What each link shows now, without asking pandoc: for links still being typed. */
	peek(path: string, written: string[]): (Shown | null)[] {
		return this.runs.shownFor(path, written);
	}

	/** What each link shows, waiting for pandoc when that's out of date: for Reading view and for a table or callout Live Preview draws, when first drawn. */
	async shownWhenReady(path: string, written: string[]): Promise<(Shown | null)[]> {
		this.checkBibliography();
		const running = this.running.get(path);
		// Reading view asks once for each section of a note: they share one run.
		if (running !== undefined && same(running.written, written)) await running.done;
		// Without an answer that's up to date it runs pandoc now and waits: when
		// that run's answer didn't count, as when everything went out of date while
		// it ran, and when an editor asked a moment ago and its timer hasn't fired.
		if (this.runs.needsAnswer(path, written, Date.now())) {
			const timer = this.timers.get(path);
			if (timer !== undefined) window.clearTimeout(timer);
			this.timers.delete(path);
			await this.render(path, written);
		}
		return this.runs.shownFor(path, written);
	}

	/** The bibliography's entry for a key, as last read, for what hovering over a citation says. */
	work(key: string): Entry | undefined {
		return this.runs.work(key);
	}

	/**
	 * Tell `listener` when a note draws again: by its path, or null for all of
	 * them, and whether because its answers went out of date, or a new one came.
	 */
	listen(listener: (path: string | null, outdated: boolean) => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	/** Every note's citation key as Obsidian has read it. */
	learnKeys(notes: readonly { path: string; frontmatter: unknown }[]): void {
		this.runs.learnKeys(notes, this.host.settings.keyProperty);
	}

	/** A setting changed: every answer goes out of date, once typing in the setting stops. */
	readonly settingsChanged = debounce(
		() => {
			this.pandoc = null;
			this.told.clear();
			this.runs.outdateAll();
			this.outdated(null);
		},
		1000,
		true,
	);

	/** A note's properties changed. */
	noteChanged(path: string, frontmatter: unknown): void {
		const outdated = this.runs.noteChanged(path, frontmatter, this.host.settings.keyProperty);
		if (outdated !== null) this.outdated(outdated === 'all' ? null : path);
	}

	/** A note was renamed. */
	renamed(from: string, to: string): void {
		this.runs.renamed(from, to);
	}

	/** A note was deleted. */
	deleted(path: string): void {
		if (this.runs.deleted(path)) this.outdated(null);
	}

	/** Due Credit is turned off: no timer may start pandoc afterwards, and an answer still coming is dropped. */
	unload(): void {
		this.settingsChanged.cancel();
		this.clearTimers(null);
		this.runs.unload();
		this.listeners.clear();
	}

	/** Answers went out of date, for one note or for all: no timer set before still counts, and every view draws again. */
	private outdated(path: string | null): void {
		this.clearTimers(path);
		this.tell(path, true);
	}

	private clearTimers(path: string | null): void {
		for (const [note, timer] of this.timers) {
			if (path !== null && note !== path) continue;
			window.clearTimeout(timer);
			this.timers.delete(note);
		}
	}

	private tell(path: string | null, outdated: boolean): void {
		for (const listener of this.listeners) listener(path, outdated);
	}

	/** Every few seconds at most, whether Better BibTeX wrote the bibliography again. */
	private checkBibliography(): void {
		if (Date.now() - this.bibliographyAt < BIBLIOGRAPHY_EVERY) return;
		this.bibliographyAt = Date.now();
		void worksToSuggest(this.host).then((entries) => {
			if (this.runs.bibliographyRead(entries)) this.outdated(null);
		});
	}

	/** Ask pandoc once `wait` has passed, and no sooner than typing stops. */
	private soon(path: string, written: string[], wait: number): void {
		this.runs.asking(path, written);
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
		const done = this.run(path, written).finally(() => {
			if (this.running.get(path)?.done === done) this.running.delete(path);
		});
		this.running.set(path, { written, done });
		return done;
	}

	private async run(path: string, written: string[]): Promise<void> {
		const ticket = this.runs.start(path, written);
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
		if (this.runs.finish(ticket, written, shown, citationProperties(frontmatter), Date.now())) this.tell(path, false);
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

		const inputs = citationInputs(settings, frontmatter, {
			vault,
			home: homedir(),
			exists: existsSync,
			onPath: (name) => findOnPath(name, process.env, path, isFile, process.platform),
		});
		if ('problem' in inputs) throw inputs.tell ? new Error(inputs.problem) : new NotNow(inputs.problem);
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
		const prepared = prepare(citationsDocument(written), lookup, {
			keyProperty: settings.keyProperty,
			title: false,
			metadata: () => citationMetadata(frontmatter),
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
