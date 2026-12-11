// The Forever Notes marks: • task, ○ event, – note, ✱ important. A port of `JournalMark` and `MarkdownEditing.mark` in
// Markup's `JournalReview.swift`. Each mark is a plain Markdown list line, so any editor shows it: `- [ ]` (or `- [x]`
// when done), `- ○`, `-` and `- ✱`.
import { trimSpaces } from "./text.ts";

export type JournalMark = "task" | "event" | "note" | "important";

export const JOURNAL_MARKS: readonly JournalMark[] = ["task", "event", "note", "important"];

/** What each mark writes at the start of a line (`marker`), its name (`title`) and the method's own sign for it (`sign`). */
export const MARK_INFO: Readonly<Record<JournalMark, { readonly marker: string; readonly title: string; readonly sign: string }>> = {
	task: { marker: "- [ ] ", title: "Task", sign: "•" },
	event: { marker: "- ○ ", title: "Event", sign: "○" },
	note: { marker: "- ", title: "Note", sign: "–" },
	important: { marker: "- ✱ ", title: "Important", sign: "✱" },
};

export interface MarkedLine {
	readonly indent: string;
	/** Undefined when the line is not a list line. A numbered line counts as a note. */
	readonly mark: JournalMark | undefined;
	readonly text: string;
}

const LINE = /^([ \t]*)(?:([-*+]|\d+[.)])[ \t]+(?:(\[[ xX]\])[ \t]+|(○)[ \t]+|(✱)[ \t]*)?)?(.*)$/;

/** A line split into its indent, its mark and its text. */
export function parseMarkedLine(line: string): MarkedLine {
	const match = LINE.exec(line);
	if (!match) return { indent: "", mark: undefined, text: line };
	const [, indent = "", list, task, event, important, text = ""] = match;
	const mark: JournalMark | undefined = list === undefined ? undefined : task ? "task" : event ? "event" : important ? "important" : "note";
	return { indent, mark, text };
}

/** True for a checked-off to-do, `- [x]`. */
export function isDone(line: string): boolean {
	return /^[ \t]*[-*+][ \t]+\[[xX]\]/.test(line);
}

/** A change to editor text, in UTF-16 offsets as CodeMirror uses: replace `from`..`to` with `insert`. */
export interface TextEdit {
	readonly from: number;
	readonly to: number;
	readonly insert: string;
	/** Where to put the caret after the edit. Undefined to leave the selection to the editor. */
	readonly caret: number | undefined;
}

/**
 * Marks the lines the selection `from`..`to` touches. Marking lines that already carry the mark turns them back into
 * plain notes, and marking notes as notes takes the dash away. Blank lines stay blank unless the caret is on one.
 * When one line is marked, the caret goes to its end.
 */
export function markLines(source: string, from: number, to: number, mark: JournalMark): TextEdit {
	const start = from <= 0 ? 0 : source.lastIndexOf("\n", from - 1) + 1;
	const lastChar = to > from ? to - 1 : from;
	const newline = source.indexOf("\n", lastChar);
	const end = newline < 0 ? source.length : newline + 1;
	const lines = source.slice(start, end).split("\n");
	const trailing = lines.length > 1 && lines.at(-1) === "";
	if (trailing) lines.pop();
	const parsed = lines.map(parseMarkedLine);
	const filled = parsed.filter((line) => trimSpaces(line.text) !== "" || line.mark !== undefined);
	const unmark = filled.length > 0 && filled.every((line) => line.mark === mark);
	const replacement =
		parsed
			.map((line) => {
				if (lines.length > 1 && line.mark === undefined && trimSpaces(line.text) === "") return line.indent + line.text;
				if (unmark) return line.indent + (mark === "note" ? "" : MARK_INFO.note.marker) + line.text;
				return line.indent + MARK_INFO[mark].marker + line.text;
			})
			.join("\n") + (trailing ? "\n" : "");
	const caret = start + replacement.length - (trailing ? 1 : 0);
	return { from: start, to: end, insert: replacement, caret: lines.length === 1 ? caret : undefined };
}
