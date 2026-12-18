// The panels around a day note: the week strip and the open tasks above it, and Tomorrow below today.
import { Component, MarkdownRenderer, moment, setIcon } from "obsidian";
import type ForeverNotesPlugin from "../../main.ts";
import type { AreaNote } from "../../areas/types.ts";
import { dayOf, placePath, taskText, type DayPlace } from "../../core/index.ts";
import { live } from "../live.ts";
import { nextDay, weekOf } from "./rules.ts";

export function addPanels(plugin: ForeverNotesPlugin): void {
	const { journal, clock } = plugin;
	const isDay = (note: AreaNote) => note.kind === "day";
	const isToday = (note: AreaNote) => note.kind === "day" && note.file.path === placePath(dayOf(clock.now()));
	const open = (date: Date) => void journal.openPlace(dayOf(date));

	plugin.areas.add({
		id: "day.week",
		area: "above",
		order: 10,
		appliesTo: isDay,
		render(el, note, component) {
			const shown = journal.placeOf(note.file) as DayPlace;
			const load = () => {
				const now = clock.now();
				const today = placePath(dayOf(now));
				return weekOf(shown, now.getFullYear()).map((date) => {
					const path = placePath(dayOf(date));
					return { date, written: journal.daysWritten(date.getFullYear(), dayOf(date)).has(path), shown: path === note.file.path, today: path === today };
				});
			};
			live(plugin, component, load, (days) => {
				el.empty();
				const strip = el.createDiv({ cls: "fn-day-week" });
				for (const day of days) {
					const button = strip.createEl("button", { cls: "fn-day-weekday", attr: { "aria-label": moment(day.date).format("dddd, MMMM D") + (day.written ? ", written" : "") } });
					button.toggleClass("is-shown", day.shown);
					button.toggleClass("is-today", day.today);
					if (day.shown) button.setAttr("aria-current", "date");
					button.createSpan({ cls: "fn-day-weekday-name", text: moment(day.date).format("ddd") });
					button.createSpan({ cls: "fn-day-weekday-number", text: String(day.date.getDate()) });
					button.createSpan({ cls: day.written ? "fn-day-dot is-written" : "fn-day-dot" });
					button.addEventListener("click", () => open(day.date));
				}
			});
		},
	});

	plugin.areas.add({
		id: "day.open-tasks",
		area: "above",
		order: 20,
		appliesTo: isToday,
		render(el, _note, component) {
			const update = live(plugin, component, () => journal.openTasks(), (tasks) => {
				el.empty();
				if (tasks.length === 0) return;
				const section = el.createDiv({ cls: "fn-day-section fn-day-open" });
				section.createDiv({ cls: "fn-day-label", text: `Open from earlier days · ${tasks.length}` });
				for (const task of tasks) {
					const text = taskText(task);
					const row = section.createDiv({ cls: "fn-day-task" });
					const tick = row.createEl("button", { cls: "fn-day-tick", attr: { "aria-label": `Check off: ${text}` } });
					setIcon(tick, "circle");
					tick.addEventListener("click", async () => {
						tick.disabled = true;
						setIcon(tick, "circle-check");
						await journal.checkTask(task);
						// Redraw even when the list did not change (the file no longer had the task there), so the circle does not stay ticked.
						await update(true);
					});
					const link = row.createEl("button", { cls: "fn-day-task-open", attr: { "aria-label": `${text}, open ${moment(task.date).format("MMMM D")}` } });
					link.createSpan({ cls: "fn-day-task-text", text });
					link.createSpan({ cls: "fn-day-when", text: moment(task.date).format("MMM D") });
					link.addEventListener("click", () => open(task.date));
				}
			});
		},
	});

	plugin.areas.add({
		id: "day.tomorrow",
		area: "below",
		order: 10,
		appliesTo: isToday,
		render(el, _note, component) {
			const date = nextDay(clock.now());
			let body: Component | undefined;
			live(plugin, component, async () => (await journal.daySection(dayOf(date), date.getFullYear()))?.body ?? "", (text) => {
				el.empty();
				if (body) component.removeChild(body);
				body = component.addChild(new Component());
				const section = el.createDiv({ cls: "fn-day-section fn-day-tomorrow", attr: { role: "button", tabindex: "0", "aria-label": `Open tomorrow, ${moment(date).format("dddd, MMMM D")}` } });
				section.createDiv({ cls: "fn-day-label", text: `Tomorrow · ${moment(date).format("dddd D")}` });
				// `markdown-rendered` is the class Obsidian's own rendered notes carry, so tasks get the marks' circle.
				const content = section.createDiv({ cls: "fn-day-tomorrow-body markdown-rendered" });
				if (text !== "") void MarkdownRenderer.render(plugin.app, text, content, placePath(dayOf(date)), body);
				section.addEventListener("click", () => open(date));
				section.addEventListener("keydown", (event) => {
					if (event.key !== "Enter" && event.key !== " ") return;
					event.preventDefault();
					open(date);
				});
			});
		},
	});
}
