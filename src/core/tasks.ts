// To-dos and blocks in day files. A port of the line, block and open task rules in Markup's `ForeverNotes.swift`.
import { isDone, parseMarkedLine } from "./marks.ts";
import { replacingYear, yearSection, yearSections } from "./sections.ts";
import { trimSpaces } from "./text.ts";

/**
 * A line of a day file that other pages show: an open to-do with the lines nested under it, a checked-off to-do,
 * a ✱ line, or a line with a `[[link]]`.
 */
export interface JournalLine {
	readonly year: number;
	/** Where the line sits among its year section's lines. */
	readonly line: number;
	/** The line, then for an open to-do the lines nested under it. */
	readonly lines: readonly [string, ...string[]];
}

/** An unchecked to-do in one day's entry, with the lines nested under it, which travel with it. */
export interface OpenTask {
	/** The day, at local midnight of `year`. */
	readonly date: Date;
	readonly path: string;
	readonly year: number;
	/** Where the to-do starts among the year section's lines. */
	readonly line: number;
	/** The to-do line and the lines nested under it, as the entry has them. */
	readonly lines: readonly [string, ...string[]];
}

/** One day file for `openTasks`: its date (any time on that day, in the year to look at), its path and its text. */
export interface DayFile {
	readonly date: Date;
	readonly path: string;
	/** Undefined when the file is missing. */
	readonly content: string | undefined;
}

/** True for an unchecked to-do line: `- [ ]`, `* [ ]` or `+ [ ]`, then a space or the end of the line. */
export function isOpenTask(line: string): boolean {
	return /^\s*[-*+] \[ \]( |$)/.test(line);
}

/** Leading spaces, with a tab counting as four. */
function indentOf(line: string): number {
	let indent = 0;
	for (const char of line) {
		if (char === " ") indent += 1;
		else if (char === "\t") indent += 4;
		else break;
	}
	return indent;
}

/** The end of the block that starts at `start`: the lines after it that are indented further and not blank. */
function blockEnd(lines: readonly string[], start: number): number {
	const indent = indentOf(lines[start] ?? "");
	let end = start + 1;
	while (end < lines.length && trimSpaces(lines[end]!) !== "" && indentOf(lines[end]!) > indent) end++;
	return end;
}

function slice(lines: readonly string[], from: number, to: number): [string, ...string[]] {
	return [lines[from]!, ...lines.slice(from + 1, to)];
}

/** The lines moved left by the first line's indent, so the first starts at the margin. */
export function outdented(lines: readonly string[]): string {
	const indent = indentOf(lines[0] ?? "");
	return lines
		.map((line) => {
			let dropped = 0;
			let at = 0;
			while (at < line.length && dropped < indent && (line[at] === " " || line[at] === "\t")) {
				dropped += line[at] === "\t" ? 4 : 1;
				at++;
			}
			return line.slice(at);
		})
		.join("\n");
}

/** The to-do's text without its marker. */
export function taskText(task: OpenTask): string {
	return task.lines[0].replace(/^\s*[-*+] \[ \] ?/, "");
}

/** The lines of a day file's sections worth showing elsewhere, in order. */
export function journalLines(content: string): JournalLine[] {
	return yearSections(content, "days").flatMap((section) => {
		const lines = section.body.split("\n");
		return lines.flatMap((line, index): JournalLine[] => {
			if (isOpenTask(line)) return [{ year: section.year, line: index, lines: slice(lines, index, blockEnd(lines, index)) }];
			const keep = line.includes("[[") || isDone(line) || (line.includes("✱") && parseMarkedLine(line).mark === "important");
			return keep ? [{ year: section.year, line: index, lines: [line] }] : [];
		});
	});
}

/**
 * The unchecked to-dos in the entries of `days` before `today`, oldest first. Each day gives the to-dos of its own
 * year's section. A to-do nested under another open one travels with it, so it is not listed on its own.
 */
export function openTasks(days: readonly DayFile[], today: Date): OpenTask[] {
	const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
	start.setFullYear(today.getFullYear());
	return days
		.filter((day) => day.date < start)
		.sort((a, b) => a.date.getTime() - b.date.getTime())
		.flatMap((day) => {
			const year = day.date.getFullYear();
			const body = day.content === undefined ? undefined : yearSection(day.content, year, "days")?.body;
			if (body === undefined) return [];
			const lines = body.split("\n");
			const date = new Date(day.date.getFullYear(), day.date.getMonth(), day.date.getDate());
			date.setFullYear(year);
			const tasks: OpenTask[] = [];
			for (let index = 0; index < lines.length; ) {
				if (!isOpenTask(lines[index]!)) {
					index++;
					continue;
				}
				const end = blockEnd(lines, index);
				tasks.push({ date, path: day.path, year, line: index, lines: slice(lines, index, end) });
				index = end;
			}
			return tasks;
		});
}

/** Changes one year's lines when `expected` still starts at `line`. Undefined when the file no longer has them there. */
function editing(content: string, year: number, line: number, expected: readonly string[], change: (lines: string[]) => void): string | undefined {
	const body = yearSection(content, year, "days")?.body;
	if (body === undefined) return undefined;
	const lines = body.split("\n");
	if (line + expected.length > lines.length || expected.some((text, offset) => lines[line + offset] !== text)) return undefined;
	change(lines);
	return replacingYear(content, year, lines.join("\n"), "days");
}

/**
 * The file's text with `task` checked off. Undefined when the file no longer has the to-do where it was.
 * As in Markup, the year's section is written back in its normal shape: one blank line after the heading and one before
 * the next heading.
 */
export function checkingTask(content: string, task: OpenTask): string | undefined {
	return editing(content, task.year, task.line, task.lines, (lines) => {
		lines[task.line] = lines[task.line]!.replace("[ ]", "[x]");
	});
}

/** The file's text without `task` and the lines nested under it. Undefined when the file no longer has the to-do where it was. */
export function removingTask(content: string, task: OpenTask): string | undefined {
	return editing(content, task.year, task.line, task.lines, (lines) => {
		lines.splice(task.line, task.lines.length);
	});
}

/** The file's text with one line of `year`'s section, `from`, rewritten as `to`. Undefined when the line changed. */
export function replacingLine(content: string, edit: { year: number; line: number; from: string; to: string }): string | undefined {
	return editing(content, edit.year, edit.line, [edit.from], (lines) => {
		lines[edit.line] = edit.to;
	});
}

/**
 * The lines that the selection `from`..`to` touches in one day's text, with the lines nested under them (UTF-16 offsets).
 * `text` is what to write on another day, moved left so the first line starts at the margin. `from` and `to` of the
 * result are what to take out of the day, with one line break. Undefined when the lines are blank.
 */
export function blockAt(text: string, from: number, to: number): { text: string; from: number; to: number } | undefined {
	const lines = text.split("\n");
	const lineAt = (offset: number) => {
		const clamped = Math.min(Math.max(offset, 0), text.length);
		let count = 0;
		for (let index = 0; index < clamped; index++) if (text.charCodeAt(index) === 10) count++;
		return count;
	};
	const first = lineAt(from);
	const last = to > from ? lineAt(to - 1) : first;
	let end = first + 1;
	for (let line = first; line <= last; line++) end = Math.max(end, blockEnd(lines, line));
	const block = lines.slice(first, end);
	if (!block.some((line) => trimSpaces(line) !== "")) return undefined;
	let start = lines.slice(0, first).reduce((sum, line) => sum + line.length + 1, 0);
	let length = block.reduce((sum, line) => sum + line.length + 1, -1);
	if (end < lines.length) length += 1;
	else if (first > 0) {
		start -= 1;
		length += 1;
	}
	return { text: outdented(block), from: start, to: start + length };
}
