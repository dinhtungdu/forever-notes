import { Component, type TFile } from "obsidian";
import { noteKind } from "../core/kind.ts";
import type { Area, AreaKind, AreaNote, Mount, Panel } from "./types.ts";

/** The kind of note at `path`: a journal kind, or `plain` for any other note. */
export const areaKind = (path: string): AreaKind => noteKind(path) ?? "plain";

/**
 * Holds the panels features add, and draws them wherever the plugin has a place for an area: the bar, and the blocks
 * above and below a note's text in live preview and reading view. A feature calls `add` once, in `load`.
 */
export class AreaRegistry {
	private readonly panels: Panel[] = [];
	private readonly mounts = new Set<{ area: Area; draw: () => void }>();

	constructor(private readonly owner: Component) {}

	/** Adds a panel to every open note it applies to. Returns a function that removes it. */
	add(panel: Panel): () => void {
		if (this.panels.some((p) => p.id === panel.id)) throw new Error(`Forever Notes: two panels share the id "${panel.id}"`);
		this.panels.push(panel);
		this.refresh(panel.area);
		return () => {
			this.panels.splice(this.panels.indexOf(panel), 1);
			this.refresh(panel.area);
		};
	}

	/** Draws every panel of `area` again (all areas when omitted). Call it when what a panel shows has changed. */
	refresh(area?: Area): void {
		for (const mount of this.mounts) if (!area || mount.area === area) mount.draw();
	}

	/** Draws the panels of `area` that apply to `file` into `container`, now and on every `refresh`. Used by the area hosts, not by features. */
	mount(area: Area, container: HTMLElement, file: TFile): Mount {
		const note: AreaNote = { file, kind: areaKind(file.path) };
		let children: Component[] = [];
		const clear = () => {
			for (const child of children) this.owner.removeChild(child);
			children = [];
			container.empty();
		};
		const draw = () => {
			clear();
			const panels = this.panels.filter((p) => p.area === area && (p.appliesTo?.(note) ?? note.kind !== "plain")).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
			for (const panel of panels) {
				const component = this.owner.addChild(new Component());
				children.push(component);
				try {
					panel.render(container.createDiv({ cls: "fn-panel", attr: { "data-panel": panel.id } }), note, component);
				} catch (error) {
					console.error(`[forever-notes] panel ${panel.id} failed`, error);
				}
			}
			container.toggleClass("is-empty", panels.length === 0);
		};
		const entry = { area, draw };
		this.mounts.add(entry);
		draw();
		return {
			destroy: () => {
				this.mounts.delete(entry);
				clear();
			},
		};
	}
}
