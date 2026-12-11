import type { Component, TFile } from "obsidian";
import type { NoteKind } from "../core/kind.ts";

/**
 * The three places a journal note has room for a feature:
 * - `bar`: pinned at the top of the note's view. It does not scroll.
 * - `above`: scrolls with the note, above its text.
 * - `below`: scrolls with the note, below its text.
 */
export type Area = "bar" | "above" | "below";

/** The journal note a panel is drawn for. */
export interface AreaNote {
	file: TFile;
	kind: NoteKind;
}

export interface Panel {
	/** Unique across features. Start it with the feature name, for example `day.week-strip`. */
	id: string;
	area: Area;
	/** Lower comes first inside the area. Default 0. */
	order?: number;
	/** Which notes get this panel. Default: every journal note. */
	appliesTo?(note: AreaNote): boolean;
	/**
	 * Draws the panel into `el`, which is empty. Called again from scratch on every `refresh`.
	 * `component` lives until the panel is removed or redrawn: register events and child components on it.
	 */
	render(el: HTMLElement, note: AreaNote, component: Component): void;
}

/** One place on screen that shows the panels of an area. */
export interface Mount {
	/** Draws the panels again. */
	refresh(): void;
	/** Removes the panels and unloads their components. */
	destroy(): void;
}
