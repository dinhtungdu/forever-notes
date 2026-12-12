import type { Component, TFile } from "obsidian";
import type { NoteKind } from "../core/kind.ts";

/**
 * The three places a note has room for a feature:
 * - `bar`: pinned at the top of the note's view. It does not scroll. Every Markdown note has one.
 * - `above`: scrolls with the note, above its text. Journal notes only.
 * - `below`: scrolls with the note, below its text. Journal notes only.
 */
export type Area = "bar" | "above" | "below";

/** A journal note's kind, or `plain` for any other Markdown note. */
export type AreaKind = NoteKind | "plain";

/** The note a panel is drawn for. */
export interface AreaNote {
	file: TFile;
	kind: AreaKind;
}

export interface Panel {
	/** Unique across features. Start it with the feature name, for example `day.week-strip`. */
	id: string;
	area: Area;
	/** Lower comes first inside the area. Default 0. */
	order?: number;
	/** Which notes get this panel. Default: every journal note. Only a `bar` panel can be drawn on a plain note. */
	appliesTo?(note: AreaNote): boolean;
	/**
	 * Draws the panel into `el`, which is empty. Called again from scratch on every `refresh`.
	 * `component` lives until the panel is removed or redrawn: register events and child components on it.
	 */
	render(el: HTMLElement, note: AreaNote, component: Component): void;
}

/** One place on screen that shows the panels of an area. */
export interface Mount {
	/** Removes the panels and unloads their components. */
	destroy(): void;
}
