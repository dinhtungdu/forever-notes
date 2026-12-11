// Month, quarter and Years panels, with Keep. Owned by the period thread.
// This stub draws a labeled box above and below the text of those notes. Replace it.
import type { Feature } from "../types.ts";

export const feature: Feature = {
	id: "period",
	load(plugin) {
		for (const area of ["above", "below"] as const) {
			plugin.areas.add({
				id: `period.stub-${area}`,
				area,
				appliesTo: (note) => note.kind === "month" || note.kind === "quarter" || note.kind === "years",
				render: (el, note) => el.createDiv({ cls: "fn-stub", text: `period (stub) · ${area} · ${note.file.basename}` }),
			});
		}
	},
};
