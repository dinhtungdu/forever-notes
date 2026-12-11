// Written once by the scaffold thread. Feature threads do not edit it: they add a folder under `src/features/`.
import { Plugin } from "obsidian";
import type { Extension } from "@codemirror/state";
import { AreaRegistry } from "./areas/registry.ts";
import { AreaHosts } from "./areas/hosts.ts";
import { liveAreas } from "./areas/live-preview.ts";
import { Clock } from "./clock.ts";
import { features } from "./features/index.ts";
import { createJournalVault } from "./vault/index.ts";

export default class ForeverNotesPlugin extends Plugin {
	/** The only source of "now". A test build can set it. */
	readonly clock = new Clock();
	/** Where features add bar items and panels. */
	readonly areas = new AreaRegistry(this);
	/** Reads and edits the journal in the vault. */
	readonly journal = createJournalVault(this.app, this.clock);
	/**
	 * Features push their editor extensions here in `load`, and the plugin registers them all at once: on desktop each
	 * registration makes Obsidian reconfigure every open editor and ask Electron for the spellcheck languages.
	 */
	readonly editorExtensions: Extension[] = [];

	async onload() {
		// Features add their panels before any area is drawn, so each panel is drawn once.
		for (const feature of features) feature.load(this);
		this.registerEditorExtension([liveAreas(this.areas), ...this.editorExtensions]);
		// Obsidian loads every plugin before it shows the notes. The bar and reading view's areas wait for the layout, in a
		// task of their own. (A timer id also works with clearInterval, so unloading first cancels it.)
		this.app.workspace.onLayoutReady(() => this.registerInterval(window.setTimeout(() => new AreaHosts(this).start())));
		await installTestHooks(this);
	}
}

declare const __FN_TEST__: boolean;
async function installTestHooks(plugin: ForeverNotesPlugin) {
	if (__FN_TEST__) (await import("./test-hooks.ts")).installTestHooks(plugin);
}
