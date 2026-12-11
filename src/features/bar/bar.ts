// The bar: the trail one step above the page, previous and next, and the calendar button.
import { setIcon } from "obsidian";
import { placeName, placeNext, placePrevious, placeTitle, placeTrail, type Place } from "../../core/index.ts";
import type ForeverNotesPlugin from "../../main.ts";
import { CalendarModal } from "./calendar.ts";

function button(parent: HTMLElement, icon: string, label: string, action: string, onClick: () => void) {
	const el = parent.createEl("button", { cls: "clickable-icon fn-bar-button", attr: { "aria-label": label, "data-action": action } });
	setIcon(el, icon);
	el.addEventListener("click", onClick);
}

export function renderBar(el: HTMLElement, place: Place, plugin: ForeverNotesPlugin): void {
	const go = (target: Place) => void plugin.journal.openPlace(target);
	const row = el.createDiv({ cls: "fn-bar-row" });

	const previous = placePrevious(place);
	if (previous) button(row, "chevron-left", `Previous: ${placeName(previous)}`, "previous", () => go(previous));

	// Markup stops the trail one step above the page: the note's own title names the page.
	const trail = row.createEl("nav", { cls: "fn-trail", attr: { "aria-label": "Trail" } });
	for (const step of placeTrail(place).slice(0, -1)) {
		if (trail.firstChild) trail.createSpan({ cls: "fn-trail-sep", text: "›" });
		trail.createEl("button", { cls: "fn-trail-item", text: placeTitle(step), attr: { "aria-label": placeName(step) } }).addEventListener("click", () => go(step));
	}

	const next = placeNext(place);
	if (next) button(row, "chevron-right", `Next: ${placeName(next)}`, "next", () => go(next));
	button(row, "calendar", "Calendar", "calendar", () => new CalendarModal(plugin).open());
}
