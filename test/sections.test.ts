// Ports of the year section cases in Markup's ForeverNotesTests.swift, plus today's heading.
import { expect, test } from "vitest";
import { addingDayHeading, addingYear, appendingToYear, removingLines, replacingYear, yearHeading, yearSections } from "../src/core/sections.ts";

const note = `---
created: 2025-11-03
---
[[✱ Home]] | [[11-02|← Back]] • [[11-04|Next →]]

***
# Tuesday 2026

#### Morning
- [ ] Vitamin D

### Key achievements
- Shipped the stream

# Monday 2025
- Rainy walk

# Later
Not part of any year.`;

test("a day file splits only on weekday year headings", () => {
	const sections = yearSections(note, "days");
	expect(sections.map((s) => s.year)).toEqual([2026, 2025]);
	expect(sections[0]?.heading).toBe("Tuesday 2026");
	expect(sections[0]?.body).toBe("#### Morning\n- [ ] Vitamin D\n\n### Key achievements\n- Shipped the stream");
	expect(sections[1]?.body).toBe("- Rainy walk");
});

test("replacing one year keeps the rest of the file", () => {
	const updated = replacingYear(note, 2026, "- [x] Vitamin D\n- New line", "days")!;
	expect(updated.startsWith("---\ncreated: 2025-11-03\n---\n[[✱ Home]]")).toBe(true);
	expect(updated).toContain("# Tuesday 2026\n\n- [x] Vitamin D\n- New line\n\n# Monday 2025\n- Rainy walk\n\n# Later");
	expect(yearSections(updated, "days").map((s) => s.body)).toEqual(["- [x] Vitamin D\n- New line", "- Rainy walk"]);
	expect(replacingYear(note, 2024, "x", "days")).toBeUndefined();
	expect(replacingYear("# Monday 2025\n- Rainy\n", 2025, "- Sunny", "days")).toBe("# Monday 2025\n\n- Sunny\n");
});

test("day years are level 1 only; ## headings inside a year are the day's own text", () => {
	const day = "# Thursday 2026\nShipped\n## Monday 2025\nMy own heading\n# Wednesday 2025\nRain";
	expect(yearSections(day, "days").map((s) => s.year)).toEqual([2026, 2025]);
	expect(yearSections(day, "days")[0]?.body).toBe("Shipped\n## Monday 2025\nMy own heading");
	expect(replacingYear(day, 2026, "Edited", "days")).toBe("# Thursday 2026\n\nEdited\n\n# Wednesday 2025\nRain");
	expect(yearSections("### Monday 2026\nDeep", "days")).toHaveLength(0);
	expect(yearSections("# Monday 2026\nRan\n# Notes\nOther", "days").map((s) => s.body)).toEqual(["Ran"]);
});

const quarter = `---
created: 2026-06-06
---
# 2025
#### Goals
- Ship filters
#### Review
## Notes
Still 2025.
# Archive
Not a year.`;

test("month, quarter and Years notes hold one section per year", () => {
	const sections = yearSections(quarter, "years");
	expect(sections.map((s) => s.year)).toEqual([2025]);
	expect(sections[0]?.body).toBe("#### Goals\n- Ship filters\n#### Review\n## Notes\nStill 2025.");
	expect(yearSections(quarter, "days")).toHaveLength(0); // a day's weekday headings are not a scale note's
	expect(replacingYear(quarter, 2025, "Done", "years")).toBe("---\ncreated: 2026-06-06\n---\n# 2025\n\nDone\n\n# Archive\nNot a year.");
	expect(yearSections("## 2026\nOld style", "years")).toHaveLength(0);
});

test("a new year goes above older years and below newer ones", () => {
	const added = addingYear(quarter, { year: 2026, body: "#### Goals\nRest", headings: "years" });
	expect(yearSections(added, "years").map((s) => s.year)).toEqual([2026, 2025]);
	expect(added).toContain("---\n\n# 2026\n\n#### Goals\nRest\n\n# 2025\n#### Goals");

	expect(addingYear("[[04-01|01]]\n\n# 2027\n- [ ] Dentist", { year: 2026, body: "Spring", headings: "years" })).toBe(
		"[[04-01|01]]\n\n# 2027\n- [ ] Dentist\n\n# 2026\n\nSpring\n",
	);
	// The oldest year goes after the last year, before the next level 1 heading.
	expect(addingYear(quarter, { year: 2024, body: "Old", headings: "years" }).endsWith("Still 2025.\n\n# 2024\n\nOld\n\n# Archive\nNot a year.")).toBe(true);
	expect(addingYear("Intro\n\n", { year: 2026, body: "First", headings: "years" })).toBe("Intro\n\n# 2026\n\nFirst\n");
});

test("a year between two others goes between them", () => {
	const day = "# Friday 2026\n\n- now\n\n# Wednesday 2024\n\n- old\n";
	expect(addingYear(day, { year: 2025, title: "Thursday 2025", body: "- mid", headings: "days" })).toBe(
		"# Friday 2026\n\n- now\n\n# Thursday 2025\n\n- mid\n\n# Wednesday 2024\n\n- old\n",
	);
});

test("removing lines takes each once, and only from its year", () => {
	const month = "# 2026\n\nTop three:\n- Ship\n- Ship\n\n# 2025\n\n- Ship\n";
	expect(removingLines(month, ["- Ship"], 2026, "years")).toBe("# 2026\n\nTop three:\n- Ship\n\n# 2025\n\n- Ship\n");
	expect(removingLines(month, ["- Gone"], 2026, "years")).toBeUndefined();
	expect(removingLines(month, ["- Ship"], 2024, "years")).toBeUndefined();
});

test("a day's heading is in English and names its weekday", () => {
	expect(yearHeading(new Date(2026, 11, 11))).toBe("Friday 2026");
	expect(yearHeading(new Date(2024, 1, 29))).toBe("Thursday 2024");
});

test("appending to a year adds to its text, or adds the year when the file has none", () => {
	const today = new Date(2026, 11, 11);
	expect(appendingToYear("# Friday 2026\n\n- one\n\n# Thursday 2025\n\n- old\n", "- two", today)).toBe(
		"# Friday 2026\n\n- one\n\n- two\n\n# Thursday 2025\n\n- old\n",
	);
	expect(appendingToYear("# Friday 2026\n\n# Thursday 2025\n\n- old\n", "- two", today)).toBe("# Friday 2026\n\n- two\n\n# Thursday 2025\n\n- old\n");
	// Markup's own result, kept: a year added above the first heading leaves a blank first line.
	expect(appendingToYear("# Thursday 2025\n\n- old\n", "- new", today)).toBe("\n# Friday 2026\n\n- new\n\n# Thursday 2025\n\n- old\n");
});

test("today's heading goes above older years, with a blank line to type on", () => {
	const today = new Date(2026, 11, 20);
	const added = addingDayHeading("# Sunday 2025\n\n- old\n\n# Friday 2024\n\n- older\n", today);
	expect(added.content).toBe("# Sunday 2026\n\n\n\n# Sunday 2025\n\n- old\n\n# Friday 2024\n\n- older\n");
	expect(added.heading).toBe(0);
	expect(added.added).toBe(true);
	// An empty heading is not a day written.
	expect(yearSections(added.content, "days")[0]).toEqual({ year: 2026, heading: "Sunday 2026", body: "" });

	expect(addingDayHeading("", today)).toEqual({ content: "# Sunday 2026\n\n", heading: 0, added: true });
	const front = addingDayHeading("---\ntags: x\n---\n# Sunday 2025\n- old", today);
	expect(front.content).toBe("---\ntags: x\n---\n\n# Sunday 2026\n\n\n\n# Sunday 2025\n- old");
	expect(front.heading).toBe(4);
	// Only newer years in the file: the new one goes after them.
	expect(addingDayHeading("# Monday 2027\n\n- later\n", today).content).toBe("# Monday 2027\n\n- later\n\n# Sunday 2026\n\n");

	const present = "# Sunday 2025\n\n# Sunday 2026\n\n- typed\n";
	expect(addingDayHeading(present, today)).toEqual({ content: present, heading: 2, added: false });
});
