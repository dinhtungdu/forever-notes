// Which days have an entry: a day file's year section with real text under its heading. An empty heading does not count.
// This follows `ForeverNotes.entries` in Markup's `ForeverNotes.swift`, and also works from a heading outline, such as
// Obsidian's metadata cache, so no file is read.
import { dayDate, placeChildren, placePath, DAYS_IN_MONTH, type DayPlace, type Place } from "./place.ts";
import { yearInHeading, yearSections } from "./sections.ts";

/** The years of a day file's sections that have text, from its text. */
export function yearsWritten(content: string): number[] {
	return yearSections(content, "days")
		.filter((section) => section.body !== "")
		.map((section) => section.year);
}

/** A note's outline: its headings, and the first line of each block of text (paragraph, list, heading, code and so on). */
export interface Outline {
	readonly headings: readonly { readonly line: number; readonly level: number; readonly text: string }[];
	/** The first line of every block, headings included. Blank lines are not blocks. */
	readonly blocks: readonly number[];
}

/** The line ranges of a day file's year sections, from its outline: from the heading line up to, not including, `end`. */
export function yearRanges(outline: Outline): { year: number; heading: number; end: number }[] {
	const top = outline.headings.filter((heading) => heading.level === 1).sort((a, b) => a.line - b.line);
	return top.flatMap((heading, index) => {
		const year = yearInHeading(`# ${heading.text}`, "days");
		return year === undefined ? [] : [{ year, heading: heading.line, end: top[index + 1]?.line ?? Number.POSITIVE_INFINITY }];
	});
}

/**
 * The years of a day file's sections that have text, from its outline. Matches `yearsWritten` for files whose year
 * headings are plain `# Friday 2026` lines outside code blocks.
 */
export function yearsWrittenFromOutline(outline: Outline): number[] {
	return yearRanges(outline)
		.filter((range) => outline.blocks.some((line) => line > range.heading && line < range.end))
		.map((range) => range.year);
}

/** The days inside a month, quarter or Years in `year`, in order. February 29 only in leap years. A day gives itself; Home gives none. */
export function placeDays(place: Place, year: number): DayPlace[] {
	switch (place.kind) {
		case "home":
			return [];
		case "day":
			return dayDate(place, year) ? [place] : [];
		case "month": {
			const days: DayPlace[] = [];
			for (let day = 1; day <= (DAYS_IN_MONTH[place.month - 1] ?? 0); day++) {
				const candidate: DayPlace = { kind: "day", month: place.month, day };
				if (dayDate(candidate, year)) days.push(candidate);
			}
			return days;
		}
		case "quarter":
		case "years":
			return (placeChildren(place) ?? []).flatMap((child) => placeDays(child, year));
	}
}

/** The paths of the days of `place` in `year` whose file has a written section for that year. */
export function writtenDayPaths(place: Place, year: number, yearsOf: (path: string) => readonly number[]): Set<string> {
	const written = new Set<string>();
	for (const day of placeDays(place, year)) {
		const path = placePath(day);
		if (yearsOf(path).includes(year)) written.add(path);
	}
	return written;
}
