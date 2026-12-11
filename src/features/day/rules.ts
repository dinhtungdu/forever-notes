// The day feature's own rules, kept free of Obsidian so plain Node tests can run them.
import { dayDate, yearInHeading, type DayPlace, type YearHeadings } from "../../core/index.ts";
import { trimSpaces } from "../../core/text.ts";

/**
 * Monday to Sunday of the week that holds `day` in `year`, each at local midnight. The week can reach into the year
 * before or after. February 29 outside a leap year takes the week of March 1.
 */
export function weekOf(day: DayPlace, year: number): Date[] {
	const anchor = dayDate(day, year) ?? new Date(year, day.month - 1, day.day);
	const monday = anchor.getDate() - ((anchor.getDay() + 6) % 7);
	return Array.from({ length: 7 }, (_, index) => new Date(anchor.getFullYear(), anchor.getMonth(), monday + index));
}

/** The day after `date`, at local midnight. December 31 gives January 1 of the next year. */
export function nextDay(date: Date): Date {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
}

/** Folded sections as Obsidian stores them: the 0-based first and last line of each fold, and the note's line count. */
export interface FoldInfo {
	folds: { from: number; to: number }[];
	lines: number;
}

/**
 * The folds that close every year section older than `year`, so only their heading shows. Sections of `year` and later
 * stay open, and so do empty ones. Folds in `current` that are not on a year heading, such as a folded `##` heading,
 * are kept when `current` is for the same text.
 */
export function foldingEarlierYears(text: string, headings: YearHeadings, year: number, current?: FoldInfo | null): FoldInfo {
	const lines = text.split("\n");
	const years = new Set<number>();
	const folds: FoldInfo["folds"] = [];
	lines.forEach((line, at) => {
		const found = yearInHeading(line, headings);
		if (found === undefined) return;
		years.add(at);
		let end = at + 1;
		while (end < lines.length && !trimSpaces(lines[end]!).startsWith("# ")) end++;
		const hasText = lines.slice(at + 1, end).some((body) => trimSpaces(body) !== "");
		if (found < year && hasText) folds.push({ from: at, to: end - 1 });
	});
	const kept = current?.lines === lines.length ? current.folds.filter((fold) => !years.has(fold.from)) : [];
	return { folds: [...kept, ...folds].sort((a, b) => a.from - b.from), lines: lines.length };
}
