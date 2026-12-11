// What happens when a journal note opens: today's day file gets its `# Friday 2026` heading with the cursor under it,
// and the sections of earlier years start folded, so this year is open and older ones show only their heading.
import { MarkdownView, type TFile } from "obsidian";
import type ForeverNotesPlugin from "../../main.ts";
import { dayOf, samePlace } from "../../core/index.ts";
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
		let cursor: number | undefined;
		if (place.kind === "day" && samePlace(place, dayOf(now))) {
			const { heading, added } = await journal.addDayHeading(file, now);
			if (added) {
				await caughtUp(view, file);
				cursor = heading + 2;
			}
		}
		if (view.file !== file) return;

		const mode = view.currentMode as unknown as FoldingMode;
		mode.applyFoldInfo?.(foldingEarlierYears(view.getViewData(), place.kind === "day" ? "days" : "years", now.getFullYear(), mode.getFoldInfo?.()));
		if (cursor !== undefined && view.getMode() === "source") {
			view.editor.setCursor({ line: cursor, ch: 0 });
			view.editor.focus();
		}
	}

	/** `vault.process` updates an open view a moment after it writes. Waits, up to a second, until the view shows the file's new text. */
	async function caughtUp(view: MarkdownView, file: TFile) {
		const content = await app.vault.cachedRead(file);
		for (let tries = 0; tries < 20 && view.getViewData() !== content; tries++) await new Promise((resolve) => window.setTimeout(resolve, 50));
	}

	const run = (file: TFile | null) => onOpen(file).catch((error) => console.error("[forever-notes] opening a journal note failed", error));
	plugin.registerEvent(app.workspace.on("file-open", (file) => void run(file)));
	app.workspace.onLayoutReady(() => void run(app.workspace.getActiveFile()));
}
