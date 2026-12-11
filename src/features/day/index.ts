// The day feature: the week strip, the open tasks of earlier days and Tomorrow around a day note, today's heading on the
// first keystroke, and earlier years folded on every journal note with year sections. Owned by the day thread.
import type { Feature } from "../types.ts";
import { todayHeading } from "./heading.ts";
import { handleOpening } from "./opening.ts";
import { addPanels } from "./panels.ts";

export const feature: Feature = {
	id: "day",
	load(plugin) {
		addPanels(plugin);
		handleOpening(plugin);
		plugin.registerEditorExtension(todayHeading(plugin.clock));
	},
};
