// Live preview: draws ○ and ✱ in place of the stored characters. The line gets a class (`fn-mark-event`, `fn-mark-important`)
// and the stored `○ ` gets a class that CSS collapses to nothing. The mark itself is CSS (see `styles.css`), drawn where the
// list's own bullet is. The class only takes effect on a real list line (`.HyperMD-list-line`), so a line inside a code block stays text.
// The raw characters show while the selection touches the marker, as Obsidian does for other syntax. Source mode stays raw.
import { editorLivePreviewField } from "obsidian";
import { type EditorState, type Extension, RangeSetBuilder } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { glyphOf } from "./lines.ts";

const GLYPH = Decoration.mark({ class: "fn-mark-glyph" });
const LINE = { event: Decoration.line({ class: "fn-mark-event" }), important: Decoration.line({ class: "fn-mark-important" }) };

function build(view: EditorView): DecorationSet {
	const { state } = view;
	const builder = new RangeSetBuilder<Decoration>();
	if (!state.field(editorLivePreviewField, false)) return builder.finish();
	let last = -1;
	for (const { from, to } of view.visibleRanges) {
		for (let pos = from; pos <= to; ) {
			const line = state.doc.lineAt(pos);
			pos = line.to + 1;
			if (line.from <= last) continue; // two visible ranges can share a line
			last = line.from;
			const glyph = glyphOf(line.text);
			if (!glyph || touches(state, line.from + glyph.markerFrom, line.from + glyph.to)) continue;
			builder.add(line.from, line.from, LINE[glyph.mark]);
			builder.add(line.from + glyph.from, line.from + glyph.to, GLYPH);
		}
	}
	return builder.finish();
}

/** True when a selection range is on the marker: it starts before the end of the glyph and ends at or after the list's dash. */
function touches(state: EditorState, from: number, to: number): boolean {
	return state.selection.ranges.some((range) => range.to >= from && range.from < to);
}

export function liveMarks(): Extension {
	return ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;
			constructor(view: EditorView) {
				this.decorations = build(view);
			}
			update(update: ViewUpdate) {
				const live = (state: EditorState) => state.field(editorLivePreviewField, false);
				if (update.docChanged || update.viewportChanged || update.selectionSet || live(update.state) !== live(update.startState)) this.decorations = build(update.view);
			}
		},
		{ decorations: (plugin) => plugin.decorations },
	);
}
