// The marks ✱ ○ and the task circle in the editor and in reading view, and a command for each mark. Marks are not an area panel.
import type { Feature } from "../types.ts";
import { addMarkCommands } from "./commands.ts";
import { liveMarks } from "./live.ts";
import { readingMarks } from "./reading.ts";

export const feature: Feature = {
	id: "marks",
	load(plugin) {
		plugin.registerEditorExtension(liveMarks());
		plugin.registerMarkdownPostProcessor(readingMarks);
		addMarkCommands(plugin);
	},
};
