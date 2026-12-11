// Journal bar: the trail, previous and next, the calendar, and the Home button. Owned by the bar thread.
// This stub draws a labeled box in the `bar` area. Replace it.
import type { Feature } from "../types.ts";

export const feature: Feature = {
	id: "bar",
	load(plugin) {
		plugin.areas.add({
			id: "bar.stub",
			area: "bar",
			render: (el, note) => el.createDiv({ cls: "fn-stub", text: `bar (stub) · ${note.kind} · ${note.file.basename}` }),
		});
	},
};
