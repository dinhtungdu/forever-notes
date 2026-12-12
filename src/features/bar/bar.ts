// The bar. On a journal note: the trail one step above the page, previous and next, and the calendar button.
// On any other note: the note's hub (or ✱ Home), and the calendar button.
import { setIcon, type Component, type TFile } from "obsidian";
import { placeName, placeNext, placePrevious, placeTitle, placeTrail, type Place } from "../../core/index.ts";
import type ForeverNotesPlugin from "../../main.ts";
import { CalendarModal } from "./calendar.ts";
import type { Hubs } from "./hubs.ts";

const HOME: Place = { kind: "home" };

function button(parent: HTMLElement, icon: string, label: string, action: string, onClick: () => void) {
	const el = parent.createEl("button", { cls: "clickable-icon fn-bar-button", attr: { "aria-label": label, "data-action": action } });
	setIcon(el, icon);
	el.addEventListener("click", onClick);
}

function trailItem(trail: HTMLElement, text: string, label: string, onClick: () => void) {
	if (trail.firstChild) trail.createSpan({ cls: "fn-trail-sep", text: "›" });
	trail.createEl("button", { cls: "fn-trail-item", text, attr: { "aria-label": label } }).addEventListener("click", onClick);
}

export function renderBar(el: HTMLElement, place: Place, plugin: ForeverNotesPlugin): void {
	const go = (target: Place) => void plugin.journal.openPlace(target);
	const row = el.createDiv({ cls: "fn-bar-row" });

	const previous = placePrevious(place);
	if (previous) button(row, "chevron-left", `Previous: ${placeName(previous)}`, "previous", () => go(previous));

	// Markup stops the trail one step above the page: the note's own title names the page.
	const trail = row.createEl("nav", { cls: "fn-trail", attr: { "aria-label": "Trail" } });
	for (const step of placeTrail(place).slice(0, -1)) trailItem(trail, placeTitle(step), placeName(step), () => go(step));

	const next = placeNext(place);
	if (next) button(row, "chevron-right", `Next: ${placeName(next)}`, "next", () => go(next));
	button(row, "calendar", "Calendar", "calendar", () => new CalendarModal(plugin).open());
}

/** The bar of a note outside the journal. Its one step changes when the note's hub does, without redrawing the rest. */
export function renderNoteBar(el: HTMLElement, file: TFile, plugin: ForeverNotesPlugin, hubs: Hubs, component: Component): void {
	const row = el.createDiv({ cls: "fn-bar-row" });
	const trail = row.createEl("nav", { cls: "fn-trail", attr: { "aria-label": "Trail" } });
	button(row, "calendar", "Calendar", "calendar", () => new CalendarModal(plugin).open());
	let shown: TFile | null | undefined = null;
	const draw = () => {
		const hub = hubs.hubOf(file);
		if (hub === shown) return;
		shown = hub;
		trail.empty();
		if (hub) trailItem(trail, hub.basename, hub.basename, () => void plugin.app.workspace.getLeaf(false).openFile(hub));
		else trailItem(trail, placeTitle(HOME), placeName(HOME), () => void plugin.journal.openPlace(HOME));
	};
	draw();
	component.register(hubs.onChange((changed) => (!changed || changed === file) && draw()));
}
