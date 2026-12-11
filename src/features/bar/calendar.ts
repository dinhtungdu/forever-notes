// The calendar: a month grid for any month of any year. A dot marks a day whose file has text in that year, today is
// outlined, later days are muted. A tap opens the day's file. A modal; Obsidian shows it as a sheet on a phone.
import { Modal, setIcon } from "obsidian";
import { dayOf, MONTH_NAMES, placeName, placePath, type DayPlace, type Place } from "../../core/index.ts";
import type ForeverNotesPlugin from "../../main.ts";
import { monthGrid, WEEKDAYS, yearChips } from "./month-grid.ts";

/** A month's days, Monday first: a dot under a day in `written`, today outlined, later days muted. The month panel draws it too. */
export function drawMonth(parent: HTMLElement, year: number, month: number, now: Date, written: ReadonlySet<string>, open: (place: DayPlace) => void): void {
	const grid = parent.createDiv({ cls: "fn-cal-grid" });
	for (const name of WEEKDAYS) grid.createSpan({ cls: "fn-cal-weekday", text: name });
	const { blanks, cells } = monthGrid(year, month, now);
	for (let i = 0; i < blanks; i++) grid.createSpan();
	for (const { place, today, later } of cells) {
		const cell = grid.createEl("button", { cls: "fn-cal-cell", text: String(place.day), attr: { "aria-label": placeName(place), "data-date": placePath(place).slice("Daily/".length, -".md".length) } });
		cell.toggleClass("is-today", today);
		cell.toggleClass("is-later", later);
		cell.toggleClass("has-dot", written.has(placePath(place)));
		cell.createSpan({ cls: "fn-cal-dot" });
		cell.addEventListener("click", () => open(place));
	}
}

export class CalendarModal extends Modal {
	private year: number;
	private month: number;
	private stop = () => {};

	constructor(private readonly plugin: ForeverNotesPlugin) {
		super(plugin.app);
		const now = plugin.clock.now();
		this.year = now.getFullYear();
		this.month = now.getMonth() + 1;
		this.modalEl.addClass("fn-calendar");
		this.setTitle("Calendar");
	}

	onOpen(): void {
		this.stop = this.plugin.journal.onChange(() => this.render()); // Fires again once the metadata cache has resolved.
		this.render();
	}

	onClose(): void {
		this.stop();
		this.contentEl.empty();
	}

	private show(year: number, month: number): void {
		this.year = year + Math.floor((month - 1) / 12);
		this.month = ((((month - 1) % 12) + 12) % 12) + 1;
		this.render();
	}

	private openDay(place: Place): void {
		this.close();
		void this.plugin.journal.openPlace(place);
	}

	private render(): void {
		const { contentEl } = this;
		const now = this.plugin.clock.now();
		contentEl.empty();

		const head = contentEl.createDiv({ cls: "fn-cal-head" });
		const step = (icon: string, label: string, by: number) => {
			const el = head.createEl("button", { cls: "clickable-icon fn-bar-button", attr: { "aria-label": label } });
			setIcon(el, icon);
			el.addEventListener("click", () => this.show(this.year, this.month + by));
		};
		step("chevron-left", "Previous month", -1);
		head.createSpan({ cls: "fn-cal-title", text: `${MONTH_NAMES[this.month - 1]} ${this.year}` });
		step("chevron-right", "Next month", 1);

		const years = contentEl.createDiv({ cls: "fn-cal-years" });
		for (const year of yearChips(this.year, now.getFullYear())) {
			const chip = years.createEl("button", { cls: "fn-cal-year", text: String(year) });
			chip.toggleClass("is-selected", year === this.year);
			chip.addEventListener("click", () => this.show(year, this.month));
		}

		const written = this.plugin.journal.daysWritten(this.year, { kind: "month", month: this.month });
		drawMonth(contentEl, this.year, this.month, now, written, (place) => this.openDay(place));

		const foot = contentEl.createDiv({ cls: "fn-cal-foot" });
		foot.createEl("button", { text: "Today" }).addEventListener("click", () => this.openDay(dayOf(now)));
		foot.createSpan({ cls: "fn-cal-hint", text: `A dot means that day's file has text in ${this.year}.` });
	}
}
