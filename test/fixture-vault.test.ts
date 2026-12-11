// The fixture vault is what every e2e scenario opens, so its format is checked here: the Forever Notes format of Markup.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const vault = join(import.meta.dirname, "../fixtures/vault");
const read = (path: string) => readFileSync(join(vault, path), "utf8");
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const days = readdirSync(join(vault, "Daily")).map((name) => name.replace(/\.md$/, ""));

/** The `# <Weekday> <YYYY>` sections of a day file, each with its text. */
function sections(text: string) {
	return text.split(/^# /m).slice(1).map((part) => {
		const [heading = "", ...rest] = part.split("\n");
		return { heading, year: Number(heading.split(" ")[1]), body: rest.join("\n").trim() };
	});
}

test("day files cover the leap year except the six days left out", () => {
	expect(days.length).toBe(366 - 6);
	expect(days).toContain("02-29");
	for (const gone of ["01-13", "03-27", "06-08", "09-21", "10-30", "11-03"]) expect(days).not.toContain(gone);
});

test("every day file holds year sections with the right weekday, newest first, and no navigation", () => {
	for (const day of days) {
		const [month, date] = day.split("-").map(Number) as [number, number];
		const text = read(`Daily/${day}.md`);
		expect(text, day).not.toMatch(/## Journal/);
		const found = sections(text);
		expect(found.length, day).toBeGreaterThan(0);
		for (const { heading, year } of found) {
			expect(heading, day).toBe(`${WEEKDAYS[new Date(Date.UTC(year, month - 1, date)).getUTCDay()]} ${year}`);
		}
		const years = found.map((s) => s.year);
		expect(years, day).toEqual([...years].sort((a, b) => b - a));
	}
});

test("today is Friday 2026-12-11, and tomorrow has the only empty year heading", () => {
	expect(sections(read("Daily/12-11.md")).map((s) => s.heading)).toEqual(["Friday 2026", "Thursday 2025", "Wednesday 2024"]);
	const empty = days.filter((day) => sections(read(`Daily/${day}.md`)).some((s) => !s.body));
	expect(empty).toEqual(["12-12"]);
	expect(sections(read("Daily/12-12.md"))[0]).toMatchObject({ heading: "Saturday 2026", body: "" });
	expect(read("Daily/11-14.md")).toMatch(/^# Saturday 2026/);
});

test("no day after today has a 2026 entry, and open tasks in the last 30 days sit on five known days", () => {
	const open: string[] = [];
	for (const day of days) {
		const mine = sections(read(`Daily/${day}.md`)).find((s) => s.year === 2026 && s.body);
		if (day > "12-11") expect(mine, day).toBeUndefined();
		if (mine && /^- \[ \]/m.test(mine.body) && day >= "11-11" && day < "12-11") open.push(day);
	}
	expect(open).toEqual(["11-14", "11-22", "12-02", "12-08", "12-10"]);
});

test("the days use every mark, and a ## heading stays inside its day", () => {
	const all = days.map((day) => read(`Daily/${day}.md`)).join("\n");
	for (const mark of ["- [ ] ", "- [x] ", "- ○ ", "- ✱ ", "- Walked"]) expect(all).toContain(mark);
	expect(read("Daily/12-11.md")).toContain("## Evening");
	expect(sections(read("Daily/12-11.md"))[0]?.body).toContain("## Evening");
});

test("the root has the months, quarters, Years, Home and the hubs", () => {
	for (const name of ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]) {
		expect(read(`✱ ${name}.md`), name).toMatch(/^# 2026\n\nTop three:\n- /);
	}
	for (const q of ["Q1", "Q2", "Q3", "Q4"]) expect(read(`✱ ${q}.md`), q).toContain("#### Review");
	expect(read("✱ Years.md")).toMatch(/^# 2026\n/);
	const home = read("✱ Home.md");
	for (const hub of ["Family & Friends", "Health", "Career", "Money", "Personal Growth", "House", "Hobbies"]) {
		expect(home).toContain(`[[✱ ${hub}]]`);
		expect(read(`✱ ${hub}.md`)).toContain("#hub");
	}
	expect(existsSync(join(vault, ".obsidian/daily-notes.json"))).toBe(true);
	expect(JSON.parse(read(".obsidian/daily-notes.json"))).toEqual({ folder: "Daily", format: "MM-DD" });
});
