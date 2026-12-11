// Only in test builds (`npm run build -- --test`): hands the e2e scripts what they need from
// `app.plugins.getPlugin('forever-notes').test`. A release build leaves this file out.
//
// `requireNode` is the plugin's own `require`, the one Obsidian hands to plugin code. The mobile-mode guard scenario uses it
// to prove that a Node load from plugin code is caught.
import type ForeverNotesPlugin from "./main.ts";

export function installTestHooks(plugin: ForeverNotesPlugin) {
	(plugin as ForeverNotesPlugin & { test?: unknown }).test = { clock: plugin.clock, requireNode: (name: string) => require(name) };
}
