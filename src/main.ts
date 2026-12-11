// Written once by the scaffold thread. Feature threads do not edit it: they add a folder under `src/features/`.
import { Plugin } from "obsidian";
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

	async onload() {
		this.registerEditorExtension(liveAreas(this.areas));
		new AreaHosts(this).start();
		for (const feature of features) feature.load(this);
		await installTestHooks(this);
	}
}

declare const __FN_TEST__: boolean;
async function installTestHooks(plugin: ForeverNotesPlugin) {
	if (__FN_TEST__) (await import("./test-hooks.ts")).installTestHooks(plugin);
}
