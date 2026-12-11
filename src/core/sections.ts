// Year sections of journal files. A port of the section rules in Markup's `ForeverNotes.swift` and of `yearHeading` and
// `appendingToYear` in `ShortcutNotes.swift`.
// A day file (`Daily/MM-DD.md`) holds one `# <Weekday> <YYYY>` section per year, newest first. A month, quarter or Years
// note holds one `# <YYYY>` section per year. Year headings are level 1 only. A `##` or deeper heading is the year's own
// text, and any other level 1 heading ends the year before it.
import { charCount, swiftInt, trimAll, trimSpaces } from "./text.ts";

export interface YearSection {
	readonly year: number;
	/** The heading without its `# `: `Friday 2026` or `2026`. */
	readonly heading: string;
	/** The year's text, trimmed of blank lines at both ends. Empty for a heading with nothing under it. */
	readonly body: string;
}

/** Which headings start a year: `days` for day files (`# Friday 2026`), `years` for month, quarter and Years notes (`# 2026`). */
export type YearHeadings = "days" | "years";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

/**
 * The year a heading line starts, or undefined when it does not start one. `line` is trimmed of spaces first.
 * Days: `# <word ending in day> <4 characters that read as a number>`. Years: `# <4 digits>`.
 */
export function yearInHeading(line: string, headings: YearHeadings): number | undefined {
	const trimmed = trimSpaces(line);
	if (!trimmed.startsWith("# ")) return undefined;
	const words = trimmed.slice(2).split(" ").filter((word) => word !== "");
	if (headings === "days") {
		const [weekday, year] = words;
		if (words.length !== 2 || weekday === undefined || year === undefined) return undefined;
		if (!weekday.toLowerCase().endsWith("day") || !/^\p{L}+$/u.test(weekday) || charCount(year) !== 4) return undefined;
		return swiftInt(year);
	}
	const [year] = words;
	return words.length === 1 && year !== undefined && /^[0-9]{4}$/.test(year) ? Number(year) : undefined;
}

/** A level 1 heading that is not a year ends the year before it. */
function endsSection(trimmed: string): boolean {
	return trimmed.startsWith("# ");
}

/** One section per level 1 year heading, in file order. */
export function yearSections(content: string, headings: YearHeadings): YearSection[] {
	const sections: YearSection[] = [];
	let current: { year: number; heading: string; lines: string[] } | undefined;
	const close = () => {
		if (current) sections.push({ year: current.year, heading: current.heading, body: trimAll(current.lines.join("\n")) });
		current = undefined;
	};
	for (const line of content.split("\n")) {
		const trimmed = trimSpaces(line);
		const year = yearInHeading(trimmed, headings);
		if (year !== undefined) {
			close();
			current = { year, heading: trimmed.replace(/^#*/, "").slice(1), lines: [] };
		} else if (endsSection(trimmed)) {
			close();
		} else {
			current?.lines.push(line);
		}
	}
	close();
	return sections;
}

/** The section of one year, if the file has it. */
export function yearSection(content: string, year: number, headings: YearHeadings): YearSection | undefined {
	return yearSections(content, headings).find((section) => section.year === year);
}

/** Where the section whose heading is at `heading` ends: the next year heading or level 1 heading, or the end of the file. */
function sectionEnd(lines: readonly string[], heading: number, headings: YearHeadings): number {
	for (let index = heading + 1; index < lines.length; index++) {
		const trimmed = trimSpaces(lines[index]!);
		if (yearInHeading(trimmed, headings) !== undefined || endsSection(trimmed)) return index;
	}
	return lines.length;
}

/**
 * The file with one year's text replaced and the rest untouched. One blank line goes after the heading and one before
 * whatever follows. Undefined when that year has no section.
 */
export function replacingYear(content: string, year: number, body: string, headings: YearHeadings): string | undefined {
	const lines = content.split("\n");
	const heading = lines.findIndex((line) => yearInHeading(line, headings) === year);
	if (heading < 0) return undefined;
	const end = sectionEnd(lines, heading, headings);
	const text = trimAll(body);
	lines.splice(heading + 1, end - heading - 1, "", ...(text === "" ? [] : [...text.split("\n"), ""]));
	return lines.join("\n");
}

/**
 * The file without `remove` in one year's text, each line once, matching whole lines with outer spaces ignored.
 * Undefined when that year holds none of them.
 */
export function removingLines(content: string, remove: readonly string[], year: number, headings: YearHeadings): string | undefined {
	const body = yearSection(content, year, headings)?.body;
	if (body === undefined) return undefined;
	const kept = body.split("\n");
	let removed = false;
	for (const line of remove) {
		const wanted = trimSpaces(line);
		const at = wanted === "" ? -1 : kept.findIndex((candidate) => trimSpaces(candidate) === wanted);
		if (at < 0) continue;
		kept.splice(at, 1);
		removed = true;
	}
	return removed ? replacingYear(content, year, kept.join("\n"), headings) : undefined;
}

/** Where a new year goes: at the first older year's heading, else at the end of the last year, else at the end of the file. */
function newYearLine(lines: readonly string[], year: number, headings: YearHeadings): number {
	const years = lines.flatMap((line, index) => {
		const found = yearInHeading(line, headings);
		return found === undefined ? [] : [{ index, year: found }];
	});
	const last = years.at(-1);
	return years.find((found) => found.year < year)?.index ?? (last ? sectionEnd(lines, last.index, headings) : lines.length);
}

/**
 * The file with a new year section above the older years, so the newest stays on top, or after the newer ones when
 * none is older. `title` is the heading without `# `, such as `Friday 2026` for a day; it defaults to the year.
 * Markup's behavior, kept as is: inserting at the very top leaves a blank first line, and an empty body leaves
 * three blank lines under the heading.
 */
export function addingYear(content: string, add: { year: number; title?: string; body: string; headings: YearHeadings }): string {
	const lines = content.split("\n");
	const section = [`# ${add.title ?? String(add.year)}`, "", ...trimAll(add.body).split("\n")];
	const at = newYearLine(lines, add.year, add.headings);
	if (at >= lines.length) {
		while (lines.length && trimSpaces(lines.at(-1)!) === "") lines.pop();
		return [...lines, "", ...section, ""].join("\n");
	}
	let start = at;
	while (start > 0 && trimSpaces(lines[start - 1]!) === "") start--;
	lines.splice(start, at - start, "", ...section, "");
	return lines.join("\n");
}

/** A day's year heading without the `#`, always in English because it is the file format: `Friday 2026`. Local time. */
export function yearHeading(date: Date): string {
	return `${WEEKDAYS[date.getDay()]} ${String(date.getFullYear()).padStart(4, "0")}`;
}

/** The day file with `text` added to the end of the year of `date`, or with that year's section added when it has none. */
export function appendingToYear(content: string, text: string, date: Date): string {
	const year = date.getFullYear();
	const body = yearSection(content, year, "days")?.body;
	const updated = body === undefined ? undefined : replacingYear(content, year, body === "" ? text : `${body}\n\n${text}`, "days");
	return updated ?? addingYear(content, { year, title: yearHeading(date), body: text, headings: "days" });
}

/**
 * The day file with the year heading of `date`, such as `# Friday 2026`, added where Markup adds a year: above the older
 * years, or after the newer ones when none is older. Unlike Markup, which adds the heading only once you type, this adds
 * an empty one so the editor has a line to type under: the heading, a blank line, the line to type on (`heading + 2`) and,
 * when a year follows, a blank line before it. `heading` is the line of the year's heading, added or not.
 */
export function addingDayHeading(content: string, date: Date): { content: string; heading: number; added: boolean } {
	const year = date.getFullYear();
	const lines = content.split("\n");
	const present = lines.findIndex((line) => yearInHeading(line, "days") === year);
	if (present >= 0) return { content, heading: present, added: false };
	const heading = `# ${yearHeading(date)}`;
	const at = newYearLine(lines, year, "days");
	if (at >= lines.length) {
		while (lines.length && trimSpaces(lines.at(-1)!) === "") lines.pop();
		const before = lines.length ? [...lines, ""] : [];
		return { content: [...before, heading, "", ""].join("\n"), heading: before.length, added: true };
	}
	let start = at;
	while (start > 0 && trimSpaces(lines[start - 1]!) === "") start--;
	const before = start > 0 ? [""] : [];
	lines.splice(start, at - start, ...before, heading, "", "", "");
	return { content: lines.join("\n"), heading: start + before.length, added: true };
}
