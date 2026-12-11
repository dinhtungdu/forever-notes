import { describe, expect, it } from "vitest";
import { foldingEarlierYears, nextDay, weekOf } from "../src/features/day/rules.ts";

const ymd = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const day = (month: number, d: number) => ({ kind: "day", month, day: d }) as const;

describe("weekOf", () => {
	it("runs Monday to Sunday, so a Sunday ends its week", () => {
		// 2026-12-13 is a Sunday.
		expect(weekOf(day(12, 13), 2026).map(ymd)).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
	});

	it("crosses into the next and the previous year", () => {
		expect(weekOf(day(12, 31), 2026).map(ymd)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
		expect(weekOf(day(1, 1), 2026).map(ymd)[0]).toBe("2025-12-29");
	});

	it("gives February 29 the week of March 1 outside a leap year", () => {
		expect(weekOf(day(2, 29), 2026).map(ymd)).toEqual(["2026-02-23", "2026-02-24", "2026-02-25", "2026-02-26", "2026-02-27", "2026-02-28", "2026-03-01"]);
		expect(weekOf(day(2, 29), 2028).map(ymd)).toContain("2028-02-29");
	});
});

describe("nextDay", () => {
	it("turns December 31 into January 1 of the next year", () => {
		expect(ymd(nextDay(new Date(2026, 11, 31, 23, 30)))).toBe("2027-01-01");
		expect(ymd(nextDay(new Date(2026, 11, 11, 12)))).toBe("2026-12-12");
	});
});

describe("foldingEarlierYears", () => {
	const dayNote = [
		"# Friday 2026", // 0
		"",
		"- today",
		"",
		"## Evening", // 4
		"",
		"- guitar",
		"",
		"# Thursday 2025", // 8
		"",
		"- tea",
		"",
		"# Wednesday 2024", // 12
		"",
		"# Tuesday 2023", // 14
		"- old",
	].join("\n");

	it("folds each older year with text from its heading to the line before the next year", () => {
		expect(foldingEarlierYears(dayNote, "days", 2026)).toEqual({
			folds: [
				{ from: 8, to: 11 },
				{ from: 14, to: 15 },
			],
			lines: 16,
		});
	});

	it("leaves every year open when they are all this year or later", () => {
		expect(foldingEarlierYears(dayNote, "days", 2023).folds).toEqual([]);
	});

	it("keeps the reader's other folds and opens this year if it was folded", () => {
		const current = { folds: [{ from: 0, to: 7 }, { from: 4, to: 7 }], lines: 16 };
		expect(foldingEarlierYears(dayNote, "days", 2026, current).folds).toEqual([
			{ from: 4, to: 7 },
			{ from: 8, to: 11 },
			{ from: 14, to: 15 },
		]);
		const stale = { folds: [{ from: 4, to: 7 }], lines: 12 };
		expect(foldingEarlierYears(dayNote, "days", 2026, stale).folds.map((fold) => fold.from)).toEqual([8, 14]);
	});

	it("reads `# 2025` headings in month, quarter and Years notes", () => {
		const month = "# 2026\n\nTop three:\n- a\n\n# 2025\n\nTop three:\n- b\n";
		expect(foldingEarlierYears(month, "years", 2026)).toEqual({ folds: [{ from: 5, to: 9 }], lines: 10 });
		expect(foldingEarlierYears(month, "days", 2026).folds).toEqual([]);
	});
});
