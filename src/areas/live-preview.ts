// The `above` and `below` areas in live preview: two block widgets in the editor's own document,
// one before the first line and one after the last. They are part of the editor's content, so they scroll with the note.
import { editorInfoField, editorLivePreviewField, type TFile } from "obsidian";
import { type EditorState, type Extension, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { noteKind } from "../core/kind.ts";
import type { AreaRegistry } from "./registry.ts";
import type { Mount } from "./types.ts";

class AreaWidget extends WidgetType {
	private mount: Mount | undefined;

	constructor(private readonly registry: AreaRegistry, private readonly area: "above" | "below", private readonly file: TFile) {
		super();
	}

	eq(other: AreaWidget): boolean {
		return other.area === this.area && other.file.path === this.file.path;
	}

	toDOM(): HTMLElement {
		const el = createDiv({ cls: `fn-area fn-area-${this.area}` });
		this.mount = this.registry.mount(this.area, el, this.file);
		return el;
	}

	destroy(): void {
		this.mount?.destroy();
	}

	// Let clicks and keys reach the panel's own buttons instead of moving the editor's cursor.
	ignoreEvent(): boolean {
		return true;
	}
}

function fileOf(state: EditorState): TFile | undefined {
	const live = state.field(editorLivePreviewField, false);
	const file = state.field(editorInfoField, false)?.file;
	return live && file && noteKind(file.path) ? file : undefined;
}

export function liveAreas(registry: AreaRegistry): Extension {
	const build = (state: EditorState): { path: string | undefined; length: number; decorations: DecorationSet } => {
		const file = fileOf(state);
		const decorations = file
			? Decoration.set([
					Decoration.widget({ widget: new AreaWidget(registry, "above", file), block: true, side: -1 }).range(0),
					Decoration.widget({ widget: new AreaWidget(registry, "below", file), block: true, side: 1 }).range(state.doc.length),
				])
			: Decoration.none;
		return { path: file?.path, length: state.doc.length, decorations };
	};
	const field = StateField.define({
		create: build,
		// The widget below sits at the end of the text, so it moves when the text changes length. Widgets that are equal keep their DOM.
		update: (value, tr) => (tr.docChanged || fileOf(tr.state)?.path !== value.path ? build(tr.state) : value),
		provide: (f) => EditorView.decorations.from(f, (value) => value.decorations),
	});
	return field;
}
