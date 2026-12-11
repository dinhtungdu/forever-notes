// Today's heading, written as Markup writes it: together with the first text typed under it. Opening a note never
// writes. While today's file has no `# Friday 2026` heading, live preview shows a faint one where it will go, and the
// first input there (typing, paste, Enter or a mark command) becomes one change: the heading and that input, so one
// undo takes both away. The heading's text and place come from the core's `missingDayHeading`.
import { editorInfoField, editorLivePreviewField } from "obsidian";
import { EditorState, StateField, Transaction, type Extension } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import type { Clock } from "../../clock.ts";
import { dayOf, missingDayHeading, placePath, yearHeading, type DayHeadingSlot } from "../../core/index.ts";

/** Where today's heading goes in this editor, or undefined when it shows another note, is not in live preview, or has the heading. */
export function todaySlot(state: EditorState, now: Date): DayHeadingSlot | undefined {
	const file = state.field(editorInfoField, false)?.file;
	if (!state.field(editorLivePreviewField, false) || file?.path !== placePath(dayOf(now))) return undefined;
	return missingDayHeading(state.doc.toString(), now);
}

/** True when input at `pos` goes under today's heading: where the heading goes, or on a blank line just before it. */
function atSlot(state: EditorState, slot: DayHeadingSlot, pos: number): boolean {
	if (pos < slot.from || pos > slot.to) return false;
	return (pos === slot.to && slot.after !== "") || state.doc.lineAt(pos).text.trim() === "";
}

// The line the cursor waits on, when it is an older year's heading: CSS hides its `#` and its caret, and the placeholder draws the caret.
const WAITING = Decoration.line({ class: "fn-day-waiting" });

class Placeholder extends WidgetType {
	constructor(
		private readonly title: string,
		private readonly pos: number,
		private readonly waiting: boolean,
	) {
		super();
	}

	eq(other: Placeholder): boolean {
		return other.title === this.title && other.pos === this.pos && other.waiting === this.waiting;
	}

	toDOM(view: EditorView): HTMLElement {
		const el = createDiv({ cls: "fn-day-placeholder" });
		el.createDiv({ cls: "fn-day-placeholder-title", text: this.title });
		const hint = el.createDiv({ cls: "fn-day-placeholder-hint" });
		if (this.waiting) hint.createSpan({ cls: "fn-day-placeholder-caret" });
		hint.appendText("Start typing to write today");
		// A tap on it puts the cursor where the heading goes.
		el.addEventListener("mousedown", (event) => {
			event.preventDefault();
			view.dispatch({ selection: { anchor: this.pos } });
			view.focus();
		});
		return el;
	}

	ignoreEvent(): boolean {
		return true;
	}
}

export function todayHeading(clock: Clock): Extension {
	const key = (state: EditorState) => `${state.field(editorLivePreviewField, false)}|${state.field(editorInfoField, false)?.file?.path}`;
	const build = (state: EditorState): { key: string; decorations: DecorationSet } => {
		const now = clock.now();
		const slot = todaySlot(state, now);
		if (!slot) return { key: key(state), decorations: Decoration.none };
		const line = state.doc.lineAt(slot.to);
		const filled = line.text.trim() !== "";
		// The cursor waits at the start of the year the heading goes above.
		const cursor = state.selection.main;
		const waiting = filled && slot.after !== "" && cursor.empty && cursor.head === slot.to;
		// Below the text when the heading goes after the last line of text, else above the line where it goes.
		const widget = Decoration.widget({ widget: new Placeholder(yearHeading(now), slot.to, waiting), block: true, side: filled && slot.after === "" ? 1 : -1 });
		const ranges = [widget.range(slot.to), ...(waiting ? [WAITING.range(line.from)] : [])];
		return { key: key(state), decorations: Decoration.set(ranges, true) };
	};
	const placeholder = StateField.define({
		create: build,
		update: (value, tr) => (tr.docChanged || tr.selection || key(tr.state) !== value.key ? build(tr.state) : value),
		provide: (f) => EditorView.decorations.from(f, (value) => value.decorations),
	});

	const write = EditorState.transactionFilter.of((tr) => {
		if (!tr.docChanged || !(tr.isUserEvent("input") || tr.isUserEvent("paste") || tr.isUserEvent("drop"))) return tr;
		const now = clock.now();
		const slot = todaySlot(tr.startState, now);
		// A change that brings the heading itself, such as a paste, is left as it is.
		if (!slot || !missingDayHeading(tr.newDoc.toString(), now)) return tr;
		const changes: { from: number; to: number; text: string }[] = [];
		tr.changes.iterChanges((from, to, _fromB, _toB, inserted) => changes.push({ from, to, text: inserted.toString() }));
		if (changes.length !== 1) return tr;
		// A mark command rewrites the whole line, so drop what the change keeps from the old text on each side.
		let { from, to, text } = changes[0]!;
		const old = tr.startState.sliceDoc(from, to);
		let same = 0;
		while (same < old.length && same < text.length && old[same] === text[same]) same++;
		from += same;
		text = text.slice(same);
		let tail = 0;
		while (tail < to - from && tail < text.length && old[old.length - 1 - tail] === text[text.length - 1 - tail]) tail++;
		to -= tail;
		text = text.slice(0, text.length - tail);
		if (from !== to || text === "" || !atSlot(tr.startState, slot, from)) return tr;
		const insert = slot.before + text + slot.after;
		return {
			changes: { from: slot.from, to: slot.to, insert },
			selection: { anchor: slot.from + slot.before.length + text.length },
			effects: tr.effects,
			userEvent: tr.annotation(Transaction.userEvent),
			scrollIntoView: true,
		};
	});
	return [placeholder, write];
}
