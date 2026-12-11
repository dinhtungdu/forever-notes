// The rules of the calendar's month grid, with no DOM: which cells a month has, which one is today, which are later.
import { dayDate, placeDays, type DayPlace } from "../../core/index.ts";

/** The weekday heads of a month grid, Monday first. */
export const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

export interface GridCell {
	place: DayPlace;
	today: boolean;
	/** After today. The calendar mutes these. */
	later: boolean;
}

export interface MonthGrid {
	/** Empty cells before the 1st: weeks start on Monday, as in the mockup. */
	blanks: number;
	cells: GridCell[];
}

/** The days of `month` (1 to 12) in `year`, as the calendar draws them. February 29 only in leap years. */
export function monthGrid(year: number, month: number, now: Date): MonthGrid {
	const key = (y: number, m: number, d: number) => y * 10000 + m * 100 + d;
	const today = key(now.getFullYear(), now.getMonth() + 1, now.getDate());
	const days = placeDays({ kind: "month", month }, year);
	const first = days[0] && dayDate(days[0], year);
	return {
		blanks: first ? (first.getDay() + 6) % 7 : 0,
		cells: days.map((place) => ({ place, today: key(year, place.month, place.day) === today, later: key(year, place.month, place.day) > today })),
	};
}

/** The year buttons of the calendar: the current year and the two before it, plus the year on show when it is another one. */
export function yearChips(shown: number, current: number): number[] {
	const years = [current - 2, current - 1, current];
	return years.includes(shown) ? years : [...years, shown].sort((a, b) => a - b);
}
