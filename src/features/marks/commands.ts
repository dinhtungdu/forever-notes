// A command for each mark, so each can sit on Obsidian's phone editor toolbar, and one "Mark" item in the editor menu.
// The new text always comes from `markLines` in the core. The command only applies it as one transaction, so undo is one step.
import type { Editor, Menu, MenuItem } from "obsidian";
import { JOURNAL_MARKS, type JournalMark, MARK_INFO, markLines } from "../../core/marks.ts";
import type ForeverNotesPlugin from "../../main.ts";

/** Lucide icons: a circle for a task, a triangle for an event, a list for a note, an asterisk for an important line. */
const ICONS: Readonly<Record<JournalMark, string>> = { task: "circle", event: "triangle", note: "list", important: "asterisk" };

/** Sets the mark on the lines the selection touches. Setting the same mark on every one of them takes it off. */
export function applyMark(editor: Editor, mark: JournalMark): void {
	const [selection] = editor.listSelections();
	if (!selection) return;
	const anchor = editor.posToOffset(selection.anchor);
	const head = editor.posToOffset(selection.head);
	const source = editor.getValue();
	const edit = markLines(source, Math.min(anchor, head), Math.max(anchor, head), mark);
	// Typed input as far as other extensions know, so a mark can be the first input that writes today's heading.
	editor.transaction({ changes: [{ from: editor.offsetToPos(edit.from), to: editor.offsetToPos(edit.to), text: edit.insert }] }, "input.mark");
	// Today's heading took the change in and placed the caret itself.
	if (editor.getValue() !== source.slice(0, edit.from) + edit.insert + source.slice(edit.to)) return;
	// The transaction reads a selection against the old text, so set it after the change. One line: the core says where the caret goes.
	// Several lines: keep them selected, so the same command can take the mark off again.
	const end = edit.from + edit.insert.length - (edit.insert.endsWith("\n") ? 1 : 0);
	if (edit.caret === undefined) editor.setSelection(editor.offsetToPos(edit.from), editor.offsetToPos(end));
	else editor.setCursor(editor.offsetToPos(edit.caret));
}

export function addMarkCommands(plugin: ForeverNotesPlugin): void {
	for (const mark of JOURNAL_MARKS) {
		plugin.addCommand({
			id: `mark-${mark}`,
			name: `Mark line as ${MARK_INFO[mark].title.toLowerCase()}`,
			icon: ICONS[mark],
			editorCallback: (editor) => applyMark(editor, mark),
		});
	}
	plugin.registerEvent(
		plugin.app.workspace.on("editor-menu", (menu, editor) => {
			menu.addItem((item) => {
				item.setTitle("Mark").setIcon("asterisk");
				// `setSubmenu` is not in Obsidian's typings, but the desktop and the phone menu both have it. Without it the four items go in the menu itself.
				const sub = (item as MenuItem & { setSubmenu?: () => Menu }).setSubmenu?.() ?? menu;
				for (const mark of JOURNAL_MARKS) sub.addItem((entry) => entry.setTitle(MARK_INFO[mark].title).setIcon(ICONS[mark]).onClick(() => applyMark(editor, mark)));
			});
		}),
	);
}
