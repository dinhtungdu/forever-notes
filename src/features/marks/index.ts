// The marks ✱ ○ – • in the editor and in reading view, and a command for each. Owned by the marks thread.
// Marks are not an area panel. Use `plugin.registerEditorExtension(...)`, `plugin.registerMarkdownPostProcessor(...)` and `plugin.addCommand(...)`.
import type { Feature } from "../types.ts";

export const feature: Feature = {
	id: "marks",
	load(_plugin) {},
};
