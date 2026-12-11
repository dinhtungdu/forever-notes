// What happens when a journal note opens: the sections of earlier years start folded, so this year is open and older
// ones show only their heading. In today's file without its heading, the cursor waits where the heading goes (see
// heading.ts). Opening never writes.
import { MarkdownView, type TFile } from "obsidian";
import type ForeverNotesPlugin from "../../main.ts";
import { dayOf, missingDayHeading, samePlace } from "../../core/index.ts";
import { foldingEarlierYears, type FoldInfo } from "./rules.ts";

/**
 * Obsidian has no public API to fold a heading. Both of a markdown view's modes have these methods: live preview folds
 * through CodeMirror and reading view collapses its heading sections. Obsidian itself calls them when it loads a note
 * and when it switches modes (`MarkdownView.setMode` reads the folds of one mode and applies them to the other), and
 * the fold arrows keep working on what they fold. Checked against Obsidian 1.15.1. If a later version drops them, the
 * notes open unfolded and nothing else breaks.
 */
interface FoldingMode {
	getFoldInfo?(): FoldInfo | null;
	applyFoldInfo?(info: FoldInfo): void;
}

export function handleOpening(plugin: ForeverNotesPlugin): void {
	const { app, journal, clock } = plugin;
	// The file each view last opened. `file-open` also fires when you switch back to a tab, and that must not fold again
	// the years you opened, so a view acts only when it shows a different file than before.
	const opened = new WeakMap<MarkdownView, string>();

	async function onOpen(file: TFile | null) {
		const view = app.workspace.getActiveViewOfType(MarkdownView);
		if (!file || !view || view.file !== file || opened.get(view) === file.path) return;
		opened.set(view, file.path);
		const place = journal.placeOf(file);
		if (!place || place.kind === "home") return;

		const now = clock.now();
		const text = view.getViewData();
		const mode = view.currentMode as unknown as FoldingMode;
		const current = mode.getFoldInfo?.();
		const folds = foldingEarlierYears(text, place.kind === "day" ? "days" : "years", now.getFullYear(), current);
		// Obsidian restores the folds a note had when it was last open. Folding again costs a full redraw of the note.
		if (JSON.stringify(folds) !== JSON.stringify(current)) mode.applyFoldInfo?.(folds);
		const live = view.getMode() === "source" && (view.getState() as { source?: boolean }).source !== true;
		const slot = live && place.kind === "day" && samePlace(place, dayOf(now)) ? missingDayHeading(text, now) : undefined;
		if (slot) {
			view.editor.setCursor(view.editor.offsetToPos(slot.to));
			view.editor.focus();
		}
	}

	const run = (file: TFile | null) => onOpen(file).catch((error) => console.error("[forever-notes] opening a journal note failed", error));
	plugin.registerEvent(app.workspace.on("file-open", (file) => void run(file)));
	app.workspace.onLayoutReady(() => void run(app.workspace.getActiveFile()));
}
