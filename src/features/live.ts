// Shared by the day and period panels: draw from the journal, and again only when what the panel shows has changed.
import type { Component } from "obsidian";
import type ForeverNotesPlugin from "../main.ts";

/**
 * Draws a panel from `load` now, and again whenever the journal changes, but only when what it shows has changed, so
 * typing in a note does not redraw it. Returns a function that loads and draws again. Each panel draw has its own
 * `component`, so the listener ends when the panel is redrawn or removed.
 */
export function live<T>(plugin: ForeverNotesPlugin, component: Component, load: () => T | Promise<T>, draw: (value: T) => void): (force?: boolean) => Promise<void> {
	let shown: string | undefined;
	let latest = 0;
	const update = async (force = false) => {
		const run = ++latest;
		try {
			const value = await load();
			const key = JSON.stringify(value);
			if (run !== latest || (key === shown && !force)) return;
			shown = key;
			draw(value);
		} catch (error) {
			console.error("[forever-notes] panel failed", error);
		}
	};
	component.register(plugin.journal.onChange(() => void update()));
	void update();
	return update;
}
