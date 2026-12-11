// Journal bar: the trail, previous and next, the calendar, the commands and the Home button. Owned by the bar thread.
import { childAround, placeNext, placeParent, placePrevious, type Place } from "../../core/index.ts";
import type ForeverNotesPlugin from "../../main.ts";
import type { Feature } from "../types.ts";
import { renderBar } from "./bar.ts";
import { CalendarModal } from "./calendar.ts";
import { addHomeButton } from "./home.ts";

export const feature: Feature = {
	id: "bar",
	load(plugin) {
		plugin.areas.add({
			id: "bar.bar",
			area: "bar",
			render: (el, note) => renderBar(el, plugin.journal.placeOf(note.file)!, plugin),
		});
		addCommands(plugin);
		addHomeButton(plugin);
	},
};

/** No default hotkeys: Obsidian's own ⌘[ and ⌘] are back and forward. */
function addCommands(plugin: ForeverNotesPlugin) {
	/** A command that goes from the open journal note to another place, and is offered only where there is one. */
	const move = (id: string, name: string, target: (place: Place) => Place | undefined) =>
		plugin.addCommand({
			id,
			name,
			checkCallback: (checking) => {
				const file = plugin.app.workspace.getActiveFile();
				const place = file && plugin.journal.placeOf(file);
				const to = place && target(place);
				if (to && !checking) void plugin.journal.openPlace(to);
				return !!to;
			},
		});
	move("previous", "Go to the previous day, month or quarter", placePrevious);
	move("next", "Go to the next day, month or quarter", placeNext);
	move("zoom-out", "Zoom out", placeParent);
	move("zoom-in", "Zoom in around today", (place) => childAround(place, plugin.clock.now()));
	plugin.addCommand({ id: "calendar", name: "Open the calendar", callback: () => new CalendarModal(plugin).open() });
	plugin.addCommand({ id: "home", name: "Open ✱ Home", callback: () => void plugin.journal.openPlace({ kind: "home" }) });
}
