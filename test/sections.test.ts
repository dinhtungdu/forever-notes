// Ports of the year section cases in Markup's ForeverNotesTests.swift, plus today's heading.
import { expect, test } from "vitest";
import { addingYear, missingDayHeading, replacingYear, yearHeading, yearSections } from "../src/core/sections.ts";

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

test("a day's heading is in English and names its weekday", () => {
	expect(yearHeading(new Date(2026, 11, 11))).toBe("Friday 2026");
	expect(yearHeading(new Date(2024, 1, 29))).toBe("Thursday 2024");
});

test("today's heading is written with the first text, above older years", () => {
	const today = new Date(2026, 11, 20);
	/** The file after typing `text` where the heading is missing, or undefined when the file has it. */
	const typing = (content: string, text: string) => {
		const slot = missingDayHeading(content, today);
		return slot && content.slice(0, slot.from) + slot.before + text + slot.after + content.slice(slot.to);
	};
	const older = "# Sunday 2025\n\n- old\n\n# Friday 2024\n\n- older\n";
	expect(missingDayHeading(older, today)).toMatchObject({ from: 0, to: 0 });
	expect(typing(older, "- new")).toBe("# Sunday 2026\n\n- new\n\n# Sunday 2025\n\n- old\n\n# Friday 2024\n\n- older\n");
	expect(yearSections(typing(older, "- new")!, "days")[0]).toEqual({ year: 2026, heading: "Sunday 2026", body: "- new" });

	expect(typing("", "x")).toBe("# Sunday 2026\n\nx");
	// Blank lines before the older year are replaced, and the editor waits at the older heading.
	const front = "---\ntags: x\n---\n\n\n# Sunday 2025\n- old";
	expect(missingDayHeading(front, today)).toMatchObject({ from: 16, to: 18 });
	expect(typing(front, "x")).toBe("---\ntags: x\n---\n\n# Sunday 2026\n\nx\n\n# Sunday 2025\n- old");
	// Only newer years, or text with no year: the new year goes after them, and the editor waits at the end.
	expect(typing("# Monday 2027\n\n- later\n", "x")).toBe("# Monday 2027\n\n- later\n\n# Sunday 2026\n\nx");
	expect(missingDayHeading("- loose\n", today)).toMatchObject({ from: 7, to: 8 });

	expect(missingDayHeading("# Sunday 2025\n\n# Sunday 2026\n\n- typed\n", today)).toBeUndefined();
});
