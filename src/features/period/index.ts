// Month, quarter and Years panels, with Keep. Owned by the period thread.
// One panel in the `above` area. A month shows its days and what came up from them, a quarter its months and what the
// months kept, Years its quarters and every day of the year. Keep copies a line into this year's section.
import { dayDate, MONTH_NAMES, placeDays, placeChildren, placeName, placePath, type Candidate, type DayPlace, type Place } from "../../core/index.ts";
import type ForeverNotesPlugin from "../../main.ts";
import { live } from "../live.ts";
import type { Feature } from "../types.ts";
import { candidateSource, isLater, isSameDay, linkParts, mondayIndex, monthSummary, dayCount, yearsCount } from "./model.ts";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

export const feature: Feature = {
	id: "period",
	load(plugin) {
		plugin.areas.add({
			id: "period.page",
			area: "above",
			appliesTo: (note) => note.kind === "month" || note.kind === "quarter" || note.kind === "years",
			render(el, note, component) {
				const place = plugin.journal.placeOf(note.file);
				if (!place) return;
				const load = async () => {
					const now = plugin.clock.now();
					const year = now.getFullYear();
					const all = await plugin.journal.reviewCandidates(place, year);
					const kept = await plugin.journal.isKept(place, year, all.map((candidate) => candidate.text));
					return {
						// The day without the time, so the page is not drawn again only because the clock moved.
						today: new Date(year, now.getMonth(), now.getDate()),
						written: [...plugin.journal.daysWritten(year, place)],
						// A line held by two days is offered once, from the first. Keep takes it off both, since it matches by text.
						open: all.filter((candidate, i) => !kept[i] && all.findIndex((other) => other.text === candidate.text) === i),
						allKept: all.length > 0 && kept.every(Boolean),
					};
				};
				const update = live(plugin, component, load, ({ today, written: paths, open, allKept }) => {
					el.empty();
					const year = today.getFullYear();
					const written = new Set(paths);
					const page = el.createDiv({ cls: `fn-period fn-period-${place.kind}` });
					if (place.kind === "month") month(plugin, page, place.month, year, today, written);
					else if (place.kind === "quarter") quarter(plugin, page, place, year, today, written);
					else years(plugin, page, year, today, written);
					review(plugin, page, place, year, open, allKept, () => update(true));
				});
			},
		});
	},
};

function month(plugin: ForeverNotesPlugin, page: HTMLElement, month: number, year: number, today: Date, written: ReadonlySet<string>): void {
	const section = page.createDiv({ cls: "fn-period-section" });
	const days = placeDays({ kind: "month", month }, year);
	const when = month === today.getMonth() + 1 ? "current" : month < today.getMonth() + 1 ? "past" : "future";
	section.createEl("p", { cls: "fn-period-summary", text: monthSummary(days.filter((day) => written.has(placePath(day))).length, year, when) });
	const grid = section.createDiv({ cls: "fn-period-grid" });
	for (const weekday of WEEKDAYS) grid.createSpan({ cls: "fn-period-head", text: weekday });
	const first = days[0] && dayDate(days[0], year);
	if (first) for (let i = 0; i < mondayIndex(first); i++) grid.createSpan();
	for (const day of days) {
		const date = dayDate(day, year)!;
		const isWritten = written.has(placePath(day));
		const cell = grid.createEl("button", {
			cls: "fn-period-cell",
			attr: { "aria-label": `${placeName(day)}${isWritten ? ", written" : ""}`, "data-date": placePath(day).slice("Daily/".length, -".md".length) },
		});
		cell.toggleClass("is-written", isWritten);
		cell.toggleClass("is-today", isSameDay(date, today));
		cell.toggleClass("is-later", isLater(date, today));
		cell.createSpan({ text: String(day.day) });
		cell.createSpan({ cls: "fn-period-dot" });
		cell.onclick = () => void plugin.journal.openPlace(day);
	}
}

function quarter(plugin: ForeverNotesPlugin, page: HTMLElement, place: Place, year: number, today: Date, written: ReadonlySet<string>): void {
	const section = page.createDiv({ cls: "fn-period-section" });
	for (const child of placeChildren(place) ?? []) {
		const days = placeDays(child, year);
		const row = section.createEl("button", { cls: "fn-period-row", attr: { "aria-label": placeName(child) } });
		row.createSpan({ cls: "fn-period-name", text: child.kind === "month" ? MONTH_NAMES[child.month - 1] : placeName(child) });
		const strip = row.createSpan({ cls: "fn-period-strip" });
		for (const day of days) dayMark(strip, day, year, today, written);
		row.createSpan({ cls: "fn-period-count", text: dayCount(days.filter((day) => written.has(placePath(day))).length) });
		row.onclick = () => void plugin.journal.openPlace(child);
	}
}

function years(plugin: ForeverNotesPlugin, page: HTMLElement, year: number, today: Date, written: ReadonlySet<string>): void {
	const section = page.createDiv({ cls: "fn-period-section" });
	for (const child of placeChildren({ kind: "years" }) ?? []) {
		const count = placeDays(child, year).filter((day) => written.has(placePath(day))).length;
		const row = section.createEl("button", { cls: "fn-period-row", attr: { "aria-label": placeName(child) } });
		row.createSpan({ cls: "fn-period-name", text: child.kind === "quarter" ? `Q${child.quarter}` : placeName(child) });
		row.createSpan({ cls: "fn-period-count is-right", text: yearsCount(count) });
		row.onclick = () => void plugin.journal.openPlace(child);
	}
	// One column per week, Monday on the top row. The cell size comes from the width, so the grid fits any screen.
	const days = placeDays({ kind: "years" }, year);
	const first = days[0] && dayDate(days[0], year);
	const offset = first ? mondayIndex(first) : 0;
	const grid = section.createDiv({ cls: "fn-period-year", attr: { role: "img", "aria-label": `Days written in ${year}` } });
	grid.style.setProperty("--fn-period-weeks", String(Math.ceil((offset + days.length) / 7)));
	for (let i = 0; i < offset; i++) grid.createEl("i");
	for (const day of days) dayMark(grid, day, year, today, written);
}

/** One small mark for a day: written, later than today, or today. */
function dayMark(parent: HTMLElement, day: DayPlace, year: number, today: Date, written: ReadonlySet<string>): void {
	const date = dayDate(day, year)!;
	const mark = parent.createEl("i", { attr: { "data-date": placePath(day).slice("Daily/".length, -".md".length) } });
	mark.toggleClass("is-written", written.has(placePath(day)));
	mark.toggleClass("is-today", isSameDay(date, today));
	mark.toggleClass("is-later", isLater(date, today));
}

/** The lines that came up from below, each with a Keep button. Nothing is drawn when there are none, or when none ever came up. */
function review(plugin: ForeverNotesPlugin, page: HTMLElement, place: Place, year: number, open: Candidate[], allKept: boolean, redraw: () => Promise<void>): void {
	if (open.length === 0 && !allKept) return;
	const section = page.createDiv({ cls: "fn-period-section fn-period-review" });
	section.createEl("p", { cls: "fn-period-label", text: place.kind === "month" ? "From your days" : place.kind === "quarter" ? "Kept by your months" : "Kept by your quarters" });
	if (open.length === 0) section.createEl("p", { cls: "fn-period-note", text: "Everything here is kept." });
	for (const candidate of open) {
		const line = section.createDiv({ cls: "fn-period-line" });
		line.createSpan({ cls: "fn-period-mark", text: candidate.reason.kind === "important" ? "✱" : candidate.reason.kind === "done" ? "✓" : "•" });
		const body = line.createSpan({ cls: "fn-period-text" });
		for (const part of linkParts(candidate.text)) body.createSpan({ cls: part.link ? "fn-period-link" : undefined, text: part.text });
		const date = candidate.source.kind === "day" ? dayDate(candidate.source, year) : undefined;
		body.createDiv({ cls: "fn-period-when", text: candidateSource(candidate, date) });
		const keep = line.createEl("button", { cls: "fn-period-keep", text: "Keep", attr: { "aria-label": `Keep: ${candidate.text}` } });
		keep.onclick = async () => {
			keep.disabled = true;
			await plugin.journal.keep(place, year, candidate.text);
			await redraw();
		};
	}
}
