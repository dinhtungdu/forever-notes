// The `above` and `below` areas in live preview: two block widgets in the editor's own document,
// one before the first line and one after the last. They are part of the editor's content, so they scroll with the note.
import { editorInfoField, editorLivePreviewField, type TFile } from "obsidian";
import { type EditorState, type Extension, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { noteKind } from "../core/kind.ts";
import type { AreaRegistry } from "./registry.ts";
import type { Mount } from "./types.ts";

// CodeMirror keeps the DOM of an equal widget and hands it to the new widget object, whose `toDOM` never ran.
// So the mount lives with the DOM node, and `destroy` finds it there.
const mounts = new WeakMap<HTMLElement, Mount>();

class AreaWidget extends WidgetType {
	// The path when the widget was made. A rename changes `file.path` in place, and the old widget must not look equal to the new one.
	private readonly path: string;

	constructor(private readonly registry: AreaRegistry, private readonly area: "above" | "below", private readonly file: TFile) {
		super();
		this.path = file.path;
	}

	eq(other: AreaWidget): boolean {
		return other.area === this.area && other.path === this.path;
	}

	toDOM(): HTMLElement {
		const el = createDiv({ cls: `fn-area fn-area-${this.area}` });
		mounts.set(el, this.registry.mount(this.area, el, this.file));
		return el;
	}

	destroy(dom: HTMLElement): void {
		mounts.get(dom)?.destroy();
		mounts.delete(dom);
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
		// A plain note has no areas here, so typing in it keeps the same empty value.
		update: (value, tr) => {
			const path = fileOf(tr.state)?.path;
			return path !== value.path || (path && tr.docChanged) ? build(tr.state) : value;
		},
		provide: (f) => EditorView.decorations.from(f, (value) => value.decorations),
	});
	return field;
}
