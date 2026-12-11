// The small rules behind the month, quarter and Years panels.
import { expect, test } from "vitest";
import { candidateSource, isLater, linkParts, mondayIndex, monthSummary, yearsCount } from "../src/features/period/model.ts";

test("weeks start on Monday", () => {
	expect(mondayIndex(new Date(2026, 11, 7))).toBe(0); // Monday
	expect(mondayIndex(new Date(2026, 11, 1))).toBe(1); // Tuesday
	expect(mondayIndex(new Date(2026, 11, 13))).toBe(6); // Sunday
});

test("a day is later only when it is a later date, whatever the time", () => {
	const today = new Date(2026, 11, 11, 23, 59);
	expect(isLater(new Date(2026, 11, 11, 0, 0), today)).toBe(false);
	expect(isLater(new Date(2026, 11, 12, 0, 0), today)).toBe(true);
	expect(isLater(new Date(2026, 11, 10, 23, 59), today)).toBe(false);
});

test("the month line says so far only for the month we are in", () => {
	expect(monthSummary(10, 2026, "current")).toBe("10 days written in 2026 so far");
	expect(monthSummary(1, 2026, "current")).toBe("1 day written in 2026 so far");
	expect(monthSummary(26, 2026, "past")).toBe("26 days written");
	expect(monthSummary(0, 2026, "past")).toBe("No days written");
	expect(monthSummary(0, 2026, "future")).toBe("Nothing written yet");
	expect(yearsCount(78)).toBe("78 days written");
});

test("a candidate names its day and why it came up, or the note that kept it", () => {
	const day = { kind: "day", month: 12, day: 11 } as const;
	const dec11 = new Date(2026, 11, 11);
	expect(candidateSource({ text: "x", reason: { kind: "important" }, source: day }, dec11)).toBe("Dec 11 · ✱ line");
	expect(candidateSource({ text: "x", reason: { kind: "done" }, source: day }, dec11)).toBe("Dec 11 · done to-do");
	expect(candidateSource({ text: "x", reason: { kind: "linked", title: "✱ Health" }, source: day }, dec11)).toBe("Dec 11 · links ✱ Health");
	expect(candidateSource({ text: "x", reason: { kind: "kept" }, source: { kind: "month", month: 10 } }, undefined)).toBe("Kept in ✱ October");
});

test("links in a line show their alias, else their target", () => {
	expect(linkParts("Painted the hallway [[✱ House]] today")).toEqual([
		{ text: "Painted the hallway ", link: false },
		{ text: "✱ House", link: true },
		{ text: " today", link: false },
	]);
	expect(linkParts("See [[Notes#Part|my notes]]")).toEqual([
		{ text: "See ", link: false },
		{ text: "my notes", link: true },
	]);
	expect(linkParts("plain")).toEqual([{ text: "plain", link: false }]);
});
