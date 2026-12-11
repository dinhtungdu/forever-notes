// Placeholder for the core thread: the vault adapter. It reads headings from Obsidian's metadata cache and writes
// with `vault.process`. Features reach it as `plugin.journal`. The core thread fills in `JournalVault` and `createJournalVault`
// and does not need to touch `src/main.ts`.
import type { App } from "obsidian";
import type { Clock } from "../clock.ts";

export interface JournalVault {}

export function createJournalVault(_app: App, _clock: Clock): JournalVault {
	return {};
}
