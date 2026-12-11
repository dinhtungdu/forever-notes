// Ports of the days written, review, Keep and hub cases in Markup's ForeverNotesTests.swift.
import { expect, test } from "vitest";
import type { DayPlace, Place } from "../src/core/place.ts";
import { candidatesFromDays, candidatesFromKept, isActiveProject, isHub, isKept, keeping, wikiLinks } from "../src/core/review.ts";
import { placeDays, writtenDayPaths, yearsWritten, yearsWrittenFromOutline, type Outline } from "../src/core/written.ts";

test("days written are years with text; an empty heading does not count", () => {
	expect(yearsWritten("# Sunday 2026\nRan\n\n# Saturday 2025\n\n")).toEqual([2026]);
	expect(yearsWritten("# Thursday 2024\nLeap\n\n# Saturday 2025\nNo such day\n")).toEqual([2024, 2025]);
	expect(yearsWritten("# Saturday 2026\n")).toEqual([]);
	expect(yearsWritten("# Friday 2026\n\n## Evening\n")).toEqual([2026]); // a ## heading is the day's own text
});

test("days written in a place skip February 29 outside leap years", () => {
	const files: Record<string, string> = { "Daily/02-29.md": "# Thursday 2024\nLeap\n\n# Saturday 2025\nNo such day\n", "Daily/02-28.md": "# Saturday 2026\nx" };
	const yearsOf = (path: string) => yearsWritten(files[path] ?? "");
	expect([...writtenDayPaths({ kind: "month", month: 2 }, 2024, yearsOf)]).toEqual(["Daily/02-29.md"]);
	expect([...writtenDayPaths({ kind: "month", month: 2 }, 2025, yearsOf)]).toEqual([]);
	expect([...writtenDayPaths({ kind: "quarter", quarter: 1 }, 2026, yearsOf)]).toEqual(["Daily/02-28.md"]);
	expect(placeDays({ kind: "years" }, 2024)).toHaveLength(366);
	expect(placeDays({ kind: "years" }, 2026)).toHaveLength(365);
	expect(placeDays({ kind: "quarter", quarter: 4 }, 2026)).toHaveLength(92);
});

/** A rough stand-in for Obsidian's metadata cache, enough for plain day files: headings, and one block per run of lines. */
function outline(content: string): Outline {
	const lines = content.split("\n");
	const headings = lines.flatMap((line, index) => {
		const match = /^(#{1,6}) (.+)$/.exec(line);
		return match ? [{ line: index, level: match[1]!.length, text: match[2]! }] : [];
	});
	const blocks = lines.flatMap((line, index) => (line.trim() !== "" && (index === 0 || /^#/.test(line) || /^(#|\s*$)/.test(lines[index - 1]!)) ? [index] : []));
	return { headings, blocks };
}

test("days written from the outline match days written from the text", () => {
	for (const content of [
		"# Friday 2026\n\n- a\n\n# Thursday 2025\n\n# Wednesday 2024\n\n- c",
		"# Saturday 2026\n",
		"# Friday 2026\n\n## Evening\n\n# Notes\n\n- not a year",
		"# Friday 2026\n# Thursday 2025\ntext",
		"intro\n\n# Friday 2026",
	]) {
		expect(yearsWrittenFromOutline(outline(content)), content).toEqual(yearsWritten(content));
	}
});

const day = (month: number, d: number): DayPlace => ({ kind: "day", month, day: d });

test("a month's review offers ✱, done and hub lines from this year, oldest day first", () => {
	const days = [
		{ place: day(12, 2), content: "# Wednesday 2026\n- [x] Shipped filters\n- [ ] Not yet\n- Coffee with [[✱ Career|work]] team\n# Monday 2025\n- ✱ Old year" },
		{ place: day(12, 1), content: "# Tuesday 2026\n- ✱ Promoted\n- plain line" },
	];
	const linked = (link: string) => (link === "✱ Career" ? "✱ Career" : undefined);
	const found = candidatesFromDays(days, 2026, linked);
	expect(found.map((c) => c.text)).toEqual(["Promoted", "Shipped filters", "Coffee with [[✱ Career|work]] team"]);
	expect(found.map((c) => c.reason)).toEqual([{ kind: "important" }, { kind: "done" }, { kind: "linked", title: "✱ Career" }]);
	expect(found[0]?.source).toEqual(day(12, 1));
	expect(candidatesFromDays([{ place: day(2, 29), content: "# Thursday 2026\n- ✱ No such day" }], 2026, linked)).toEqual([]);
});

test("Keep writes under the label, and kept lines rise to the quarter", () => {
	const december = "Days\n\n# 2026\n\nTop three:\n- First\n\nNotes after\n\n# 2025\nTop three:\n- Old";
	const month: Place = { kind: "month", month: 12 };
	const kept = keeping(december, "Second", month, 2026);
	expect(kept).toBe("Days\n\n# 2026\n\nTop three:\n- First\n- Second\n\nNotes after\n\n# 2025\nTop three:\n- Old");
	expect(isKept(kept, "Second", 2026)).toBe(true);
	expect(isKept(kept, "Old", 2026)).toBe(false);

	// A missing year and label are added above older years.
	expect(keeping("Days\n\n# 2025\n- x", "Promoted", { kind: "month", month: 11 }, 2026)).toBe("Days\n\n# 2026\n\nTop three:\n- Promoted\n\n# 2025\n- x");
	expect(keeping("# 2026\n#### Goals\n- Rest\n#### Review", "Promoted", { kind: "quarter", quarter: 4 }, 2026)).toBe(
		"# 2026\n\n#### Goals\n- Rest\n#### Review\n- Promoted\n",
	);
	// Years has no label: the line goes at the end of the year.
	expect(keeping("# 2026\n\n- One\n\n# 2025\n", "Two", { kind: "years" }, 2026)).toBe("# 2026\n\n- One\n- Two\n\n# 2025\n");

	const rising = candidatesFromKept([{ place: month, content: kept }, { place: { kind: "month", month: 11 }, content: "# 2026\n- No label, so every list line\nprose" }], 2026);
	expect(rising.map((c) => c.text)).toEqual(["First", "Second", "No label, so every list line"]);
	// A quarter gives what it kept under Review, not its goals.
	expect(candidatesFromKept([{ place: { kind: "quarter", quarter: 4 }, content: "# 2026\n#### Goals\n- Rest\n#### Review\n- Promoted" }], 2026).map((c) => c.text)).toEqual(["Promoted"]);
});

test("hubs need ✱ and #hub, and are never journal notes; #done ends a project", () => {
	expect(isHub("✱ Career.md", ["#hub", "#career"])).toBe(true);
	expect(isHub("Hubs/✱ Career.md", ["Hub"])).toBe(true);
	expect(isHub("✱ December.md", ["hub"])).toBe(false);
	expect(isHub("✱ Coffee.md", [])).toBe(false);
	expect(isHub("Coffee.md", ["hub"])).toBe(false);
	expect(isHub("✱ Coffee.md", ["hub/sub"])).toBe(false);
	expect(isActiveProject(["#project"])).toBe(true);
	expect(isActiveProject(["project", "done"])).toBe(false);
	expect(isActiveProject(["done"])).toBe(false);
});

test("links are read from a line, but not from inline code", () => {
	expect(wikiLinks("See [[✱ Career|work]] and [[Plan#Goals]] but not `[[Code]]`")).toEqual(["✱ Career", "Plan"]);
});
