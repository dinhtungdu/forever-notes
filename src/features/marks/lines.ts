// Finds the stored ○ or ✱ at the start of a list line, and the text of one rendered list item. Pure: no Obsidian imports.
// The rules are `parseMarkedLine` in `src/core/marks.ts`, which the commands also use.
import { type JournalMark, parseMarkedLine } from "../../core/marks.ts";

/** The marks that get a drawn glyph in place of stored characters. A task is a checkbox, and a note is the list's own bullet. */
export type GlyphMark = Extract<JournalMark, "event" | "important">;

export interface Glyph {
	readonly mark: GlyphMark;
	/** Offsets in the line: where the list marker `-` starts, and the stored `○ ` or `✱ ` (with its spaces) that the drawn mark replaces. */
	readonly markerFrom: number;
	readonly from: number;
	readonly to: number;
}

const CHARS: Readonly<Record<GlyphMark, string>> = { event: "○", important: "✱" };

/** The glyph of a source line such as `- ○ Dinner`, or undefined when the line is not a bullet line with an event or important mark. */
export function glyphOf(line: string): Glyph | undefined {
	const { indent, mark, text } = parseMarkedLine(line);
	if (mark !== "event" && mark !== "important") return undefined;
	if (!"-*+".includes(line.charAt(indent.length))) return undefined; // a numbered line keeps its number
	return { mark, markerFrom: indent.length, from: line.indexOf(CHARS[mark], indent.length), to: line.length - text.length };
}

/** The same glyph at the start of a rendered list item's text, as `○ Dinner`: how many characters to take off, and which mark it is. */
export function renderedGlyph(text: string): { readonly mark: GlyphMark; readonly length: number } | undefined {
	const match = /^(?:(○)|(✱))[ \t]+/.exec(text) ?? /^(✱)$/.exec(text);
	return match ? { mark: match[1] === "○" ? "event" : "important", length: match[0].length } : undefined;
}
