import type ForeverNotesPlugin from "../main.ts";

/**
 * One feature of the plugin. It lives in its own folder, `src/features/<id>/`, and exports a `feature` from `index.ts`.
 * `load` runs once when the plugin loads. Everything a feature starts goes through `plugin` (`plugin.registerEvent`,
 * `plugin.addCommand`, and so on), so Obsidian cleans it up on unload. Editor extensions go in `plugin.editorExtensions`,
 * which the plugin registers once all features have loaded.
 */
export interface Feature {
	id: string;
	load(plugin: ForeverNotesPlugin): void;
}
