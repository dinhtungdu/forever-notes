// The vault adapter: the journal rules of `src/core/` applied to the notes in the vault. Features reach it as
// `plugin.journal`. Reads use Obsidian's metadata cache or `cachedRead`; every write is one `vault.process`
// read-modify-write, so open editors update and a sync from another app cannot be lost in between.
import { getAllTags, TFile, type App, type CachedMetadata, type EventRef } from "obsidian";
import type { Clock } from "../clock.ts";
import {
	addingDayHeading,
	candidatesFromDays,
	candidatesFromKept,
	checkingTask,
	dayOf,
	DAYS_IN_MONTH,
	isActiveProject,
	isHub,
	isKept,
	isProject,
	keeping,
	openTasks,
	placeChildren,
	placeFromPath,
	placePath,
	writtenDayPaths,
	yearRanges,
	yearSection,
	yearsWrittenFromOutline,
	type Candidate,
	type DayFile,
	type DayPlace,
	type OpenTask,
	type Outline,
	type Place,
	type YearSection,
} from "../core/index.ts";

/** How far back the open tasks of a day look, as in Markup. */
const LOOK_BACK_DAYS = 30;
const YEARS: Place = { kind: "years" };

export interface JournalVault {
	/** The path of `✱ Home.md`. */
	readonly homePath: string;
	/** The journal place of a note, or undefined when it is not a journal note. */
	placeOf(file: TFile | string): Place | undefined;
	/** The note of a place, or null when it has no file yet. */
	fileOf(place: Place): TFile | null;
	/** Opens a place in the current leaf, creating an empty note (and the `Daily` folder) when it is missing. */
	openPlace(place: Place): Promise<TFile>;
	/**
	 * The paths of the day files, such as `Daily/12-11.md`, that have a section with text for `year`, among the days of
	 * `within` (default: the whole year). An empty heading does not count. Reads only the metadata cache.
	 */
	daysWritten(year: number, within?: Place): ReadonlySet<string>;
	/** The open to-dos of the 30 days before today, oldest first, each from its own year's section. */
	openTasks(): Promise<OpenTask[]>;
	/** Ticks a to-do in its day file. False when the file no longer has it where it was. */
	checkTask(task: OpenTask): Promise<boolean>;
	/** A day's section for one year, such as tomorrow's, or undefined when the file or the section is missing. */
	daySection(day: DayPlace, year: number): Promise<YearSection | undefined>;
	/**
	 * Adds the heading of `date` (default today), such as `# Friday 2026`, to a day file when it is missing, above the
	 * older years. Returns the heading's line. After a new heading, the line to type on is `heading + 2`.
	 */
	addDayHeading(file: TFile, date?: Date): Promise<{ heading: number; added: boolean }>;
	/**
	 * What a month, quarter or Years can keep in `year`: a month's ✱ lines, done to-dos and lines linking a hub or an
	 * active project; a quarter's months' or the years' quarters' kept lines. Empty for other places.
	 */
	reviewCandidates(place: Place, year: number): Promise<Candidate[]>;
	/** Keeps `text` in the place's `year` section, under `Top three:` or `#### Review`. False when it was already kept. */
	keep(place: Place, year: number, text: string): Promise<boolean>;
	/** For each line, true when the place's `year` section already holds it. Reads the note once. */
	isKept(place: Place, year: number, texts: readonly string[]): Promise<boolean[]>;
	/**
	 * Calls `listener` when a journal note, a hub or a project changes, is deleted or is renamed, and once the metadata
	 * cache has first resolved. Returns a function that stops it: hand it to `component.register`.
	 */
	onChange(listener: () => void): () => void;
}

export function createJournalVault(app: App, clock: Clock): JournalVault {
	const { vault, metadataCache, workspace } = app;
	const fileOf = (place: Place) => vault.getFileByPath(placePath(place));
	const tagsOf = (cache: CachedMetadata | null) => (cache ? (getAllTags(cache) ?? []) : []);

	function yearsWritten(path: string): number[] {
		const file = vault.getFileByPath(path);
		const cache = file && metadataCache.getFileCache(file);
		return cache ? yearsWrittenFromOutline(outline(cache)) : [];
	}

	/** The title of the hub or active project that `link`, written in `from`, names. */
	function linkedTitle(link: string, from: string): string | undefined {
		const target = metadataCache.getFirstLinkpathDest(link, from);
		if (!target) return undefined;
		const tags = tagsOf(metadataCache.getFileCache(target));
		return isHub(target.path, tags) || isActiveProject(tags) ? target.basename : undefined;
	}

	async function read(place: Place): Promise<{ place: Place; content: string } | undefined> {
		const file = fileOf(place);
		return file ? { place, content: await vault.cachedRead(file) } : undefined;
	}

	async function ensureFile(place: Place): Promise<TFile> {
		const existing = fileOf(place);
		if (existing) return existing;
		const path = placePath(place);
		const folder = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
		if (folder && !vault.getFolderByPath(folder)) await vault.createFolder(folder);
		return vault.create(path, "");
	}

	/** Changes a note with one `vault.process`. `change` returns undefined to leave it as it is. True when it changed. */
	async function process(file: TFile, change: (content: string) => string | undefined): Promise<boolean> {
		let changed = false;
		await vault.process(file, (content) => {
			const updated = change(content);
			changed = updated !== undefined && updated !== content;
			return changed ? updated! : content;
		});
		return changed;
	}

	const listeners = new Set<() => void>();
	let refs: { off(): void }[] = [];
	const emit = () => listeners.forEach((listener) => listener());
	const matters = (path: string, cache: CachedMetadata | null) => {
		if (placeFromPath(path)) return true;
		const tags = tagsOf(cache);
		return isHub(path, tags) || isProject(tags);
	};
	function listen() {
		let resolved = false;
		const on = (ref: EventRef, owner: { offref(ref: EventRef): void }) => ({ off: () => owner.offref(ref) });
		refs = [
			on(metadataCache.on("changed", (file, _data, cache) => matters(file.path, cache) && emit()), metadataCache),
			on(metadataCache.on("deleted", (file, cache) => matters(file.path, cache) && emit()), metadataCache),
			on(
				vault.on("rename", (file, oldPath) => {
					if (file instanceof TFile && (matters(file.path, metadataCache.getFileCache(file)) || placeFromPath(oldPath))) emit();
				}),
				vault,
			),
			on(
				metadataCache.on("resolved", () => {
					if (!resolved) emit();
					resolved = true;
				}),
				metadataCache,
			),
		];
	}

	return {
		homePath: placePath({ kind: "home" }),

		placeOf: (file) => placeFromPath(typeof file === "string" ? file : file.path),

		fileOf,

		async openPlace(place) {
			const file = await ensureFile(place);
			await workspace.getLeaf(false).openFile(file);
			return file;
		},

		daysWritten: (year, within = YEARS) => writtenDayPaths(within, year, yearsWritten),

		async openTasks() {
			const today = clock.now();
			const days: DayFile[] = [];
			for (let back = 1; back <= LOOK_BACK_DAYS; back++) {
				const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
				const file = vault.getFileByPath(placePath(dayOf(date)));
				const cache = file && metadataCache.getFileCache(file);
				if (!file || !cache || !hasOpenTask(cache, date.getFullYear())) continue;
				days.push({ date, path: file.path, content: await vault.cachedRead(file) });
			}
			return openTasks(days, today);
		},

		async checkTask(task) {
			const file = vault.getFileByPath(task.path);
			return file ? process(file, (content) => checkingTask(content, task)) : false;
		},

		async daySection(day, year) {
			const note = await read(day);
			return note && yearSection(note.content, year, "days");
		},

		async addDayHeading(file, date = clock.now()) {
			const present = addingDayHeading(await vault.cachedRead(file), date);
			if (!present.added) return present;
			let added = false;
			const content = await vault.process(file, (data) => {
				const result = addingDayHeading(data, date);
				added = result.added;
				return result.content;
			});
			return { heading: addingDayHeading(content, date).heading, added };
		},

		async reviewCandidates(place, year) {
			if (place.kind === "month") {
				const days: { place: DayPlace; content: string }[] = [];
				for (let day = 1; day <= (DAYS_IN_MONTH[place.month - 1] ?? 0); day++) {
					const note = await read({ kind: "day", month: place.month, day });
					if (note) days.push({ place: { kind: "day", month: place.month, day }, content: note.content });
				}
				return candidatesFromDays(days, year, linkedTitle);
			}
			if (place.kind === "quarter" || place.kind === "years") {
				const notes = await Promise.all((placeChildren(place) ?? []).map(read));
				return candidatesFromKept(
					notes.filter((note) => note !== undefined),
					year,
				);
			}
			return [];
		},

		async keep(place, year, text) {
			const file = await ensureFile(place);
			return process(file, (content) => (isKept(content, text, year) ? undefined : keeping(content, text, place, year)));
		},

		async isKept(place, year, texts) {
			const note = await read(place);
			return texts.map((text) => note !== undefined && isKept(note.content, text, year));
		},

		onChange(listener) {
			if (listeners.size === 0) listen();
			listeners.add(listener);
			return () => {
				if (!listeners.delete(listener) || listeners.size) return;
				refs.forEach((ref) => ref.off());
				refs = [];
			};
		},
	};
}

/**
 * The cheap first check before reading a day file for open tasks, as Markup checks its index: the metadata cache lists an
 * unchecked to-do inside the section of `year`. The read then applies Markup's exact rule.
 */
function hasOpenTask(cache: CachedMetadata, year: number): boolean {
	const range = yearRanges(outline(cache)).find((section) => section.year === year);
	return range !== undefined && (cache.listItems ?? []).some((item) => item.task === " " && item.position.start.line > range.heading && item.position.start.line < range.end);
}

/** A note's outline from the metadata cache: its headings, and the first line of each block of text. */
function outline(cache: CachedMetadata): Outline {
	return {
		headings: (cache.headings ?? []).map((h) => ({ line: h.position.start.line, level: h.level, text: h.heading })),
		blocks: (cache.sections ?? []).map((s) => s.position.start.line),
	};
}
