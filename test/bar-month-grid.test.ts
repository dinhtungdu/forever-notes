import { describe, expect, it } from "vitest";
import { monthGrid, yearChips } from "../src/features/bar/month-grid.ts";

const TODAY = new Date(2026, 11, 11, 12); // Friday 2026-12-11

describe("monthGrid", () => {
	it("starts December 2026 on a Tuesday, with Monday first", () => {
		const grid = monthGrid(2026, 12, TODAY);
		expect(grid.blanks).toBe(1);
		expect(grid.cells).toHaveLength(31);
	});

	it("has no blanks when the 1st is a Monday, and six when it is a Sunday", () => {
		expect(monthGrid(2027, 2, TODAY).blanks).toBe(0); // Mon 1 Feb 2027
		expect(monthGrid(2026, 2, TODAY).blanks).toBe(6); // Sun 1 Feb 2026
	});

	it("gives February 29 only in leap years", () => {
		expect(monthGrid(2024, 2, TODAY).cells).toHaveLength(29);
		expect(monthGrid(2025, 2, TODAY).cells).toHaveLength(28);
		expect(monthGrid(2100, 2, TODAY).cells).toHaveLength(28);
	});

	it("marks today, and the days after it, only in the right year", () => {
		const december = monthGrid(2026, 12, TODAY).cells;
		expect(december.filter((c) => c.today).map((c) => c.place.day)).toEqual([11]);
		expect(december.filter((c) => c.later).map((c) => c.place.day)[0]).toBe(12);
		expect(december.filter((c) => c.later)).toHaveLength(20);
		// The same month a year earlier is all past, and a year later all later: today is outlined once only.
		expect(monthGrid(2025, 12, TODAY).cells.some((c) => c.today || c.later)).toBe(false);
		expect(monthGrid(2027, 12, TODAY).cells.every((c) => c.later && !c.today)).toBe(true);
		// An earlier month of today's year has no later days, a later one has only later days.
		expect(monthGrid(2026, 11, TODAY).cells.some((c) => c.later)).toBe(false);
		expect(monthGrid(2026, 12, new Date(2026, 0, 31)).cells.every((c) => c.later)).toBe(true);
	});
});

describe("yearChips", () => {
	it("shows the current year and the two before it", () => {
		expect(yearChips(2025, 2026)).toEqual([2024, 2025, 2026]);
	});

	it("adds the year on show when it is another one, in order", () => {
		expect(yearChips(2019, 2026)).toEqual([2019, 2024, 2025, 2026]);
		expect(yearChips(2030, 2026)).toEqual([2024, 2025, 2026, 2030]);
	});
});
