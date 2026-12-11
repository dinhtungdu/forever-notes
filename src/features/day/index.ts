// Day-note panels: week strip, open tasks, Tomorrow, today's heading, folded years. Owned by the day thread.
// This stub draws a labeled box above and below the text of day notes. Replace it.
import type { Feature } from "../types.ts";

export const feature: Feature = {
	id: "day",
	load(plugin) {
		for (const area of ["above", "below"] as const) {
			plugin.areas.add({
				id: `day.stub-${area}`,
				area,
				appliesTo: (note) => note.kind === "day",
				render: (el, note) => el.createDiv({ cls: "fn-stub", text: `day (stub) · ${area} · ${note.file.basename}` }),
			});
		}
	},
};
