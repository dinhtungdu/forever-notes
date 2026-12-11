// Ports of the mark, open task and block cases in Markup's ForeverNotesTests.swift.
import { expect, test } from "vitest";
import { markLines, parseMarkedLine, type JournalMark } from "../src/core/marks.ts";
import { yearSections } from "../src/core/sections.ts";
import { blockAt, checkingTask, journalLines, openTasks, outdented, removingTask, replacingLine, taskText, type DayFile } from "../src/core/tasks.ts";

function marked(text: string, from: number, to: number, mark: JournalMark): string {
	const edit = markLines(text, from, to, mark);
	return text.slice(0, edit.from) + edit.insert + text.slice(edit.to);
}

test("marks replace the line marker and toggle off", () => {
	expect(marked("Call Ana", 2, 2, "task")).toBe("- [ ] Call Ana");
	expect(marked("  - [x] Call Ana\nNext", 3, 3, "important")).toBe("  - ✱ Call Ana\nNext"); // keeps the indent
	expect(marked("- ✱ Big day", 0, 0, "important")).toBe("- Big day"); // marking again turns it back into a note
	expect(marked("- Lunch", 0, 0, "note")).toBe("Lunch");
	expect(marked("1. Dentist", 0, 0, "event")).toBe("- ○ Dentist");
	const two = "- ○ Gym\n\nWalk\n";
	expect(marked(two, 0, two.length - 1, "important")).toBe("- ✱ Gym\n\n- ✱ Walk\n"); // blank lines stay blank
	expect(marked("", 0, 0, "event")).toBe("- ○ "); // the caret's blank line gets the mark to type after
	expect(parseMarkedLine("- [x] Done").mark).toBe("task");
	expect(parseMarkedLine("Plain").mark).toBeUndefined();
});

test("marking one line puts the caret at its end; several lines leave it alone", () => {
	expect(markLines("a\nCall Ana\nb", 3, 3, "task")).toEqual({ from: 2, to: 11, insert: "- [ ] Call Ana\n", caret: 16 });
	expect(markLines("a\nb", 0, 3, "task").caret).toBeUndefined();
});

const today = new Date(2026, 10, 4);
const dayFile = (offset: number, content: string): DayFile => {
	const date = new Date(2026, 10, 4 + offset);
	const path = `Daily/${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}.md`;
	return { date, path, content };
};

test("open tasks from earlier days check off and move with their nested lines", () => {
	const earlier = `# Monday 2026
- [ ] Groceries
  - oat milk
  - [ ] eggs
- [x] Dry cleaning
- Offsite
  - [ ] Book the cabin
Notes about [ ] brackets

# Sunday 2025
- [ ] Last year's to-do`;
	const days = [dayFile(-1, "# Tuesday 2026\n- [ ] Yesterday"), dayFile(-2, earlier), dayFile(0, "# Wednesday 2026\n- [ ] Today")];
	const open = openTasks(days, today);
	// Oldest first; eggs travels with Groceries; checked, other years and today stay out.
	expect(open.map(taskText)).toEqual(["Groceries", "Book the cabin", "Yesterday"]);
	expect(open[0]?.lines).toEqual(["- [ ] Groceries", "  - oat milk", "  - [ ] eggs"]);
	expect(outdented(open[1]!.lines)).toBe("- [ ] Book the cabin");

	const checked = checkingTask(earlier, open[1]!)!;
	expect(yearSections(checked, "days")[0]?.body).toBe(
		"- [ ] Groceries\n  - oat milk\n  - [ ] eggs\n- [x] Dry cleaning\n- Offsite\n  - [x] Book the cabin\nNotes about [ ] brackets",
	);
	expect(yearSections(checked, "days")[1]?.body).toBe("- [ ] Last year's to-do");

	const removed = removingTask(earlier, open[0]!)!;
	expect(yearSections(removed, "days")[0]?.body).toBe("- [x] Dry cleaning\n- Offsite\n  - [ ] Book the cabin\nNotes about [ ] brackets");
	expect(removingTask(removed, open[1]!)).toBeUndefined(); // a to-do no longer where it was is left alone
	expect(checkingTask(removed, open[0]!)).toBeUndefined();
});

test("ticking a task changes only its line in a file already in Markup's shape", () => {
	const day = "# Tuesday 2026\n\n- [ ] Call about [[✱ Career|career]]\n- Lunch\n\n# Monday 2025\n\nTalked [[✱ career]] again\n[[✱ Careers]] is another hub";
	const [task] = openTasks([{ date: new Date(2026, 11, 1), path: "Daily/12-01.md", content: day }], new Date(2026, 11, 2));
	expect(checkingTask(day, task!)).toBe(day.replace("- [ ] Call", "- [x] Call"));
	expect(replacingLine(day, { year: 2025, line: 0, from: "Talked [[✱ career]] again", to: "Met [[✱ Career]]" })).toBe(
		day.replace("Talked [[✱ career]] again", "Met [[✱ Career]]") + "\n",
	);
	expect(replacingLine(day, { year: 2026, line: 0, from: "Talked [[✱ career]] again", to: "x" })).toBeUndefined();
});

test("a block to move takes the selected lines with the lines nested under them", () => {
	const text = "☕️ plans\n- [ ] Groceries\n  - oat milk\n  - [ ] eggs\n- Offsite\n\n- [ ] Call mom";
	const taking = (from: number, to = from) => {
		const block = blockAt(text, from, to);
		return block && { moved: block.text, rest: text.slice(0, block.from) + text.slice(block.to) };
	};
	const groceries = text.indexOf("Groceries");
	expect(taking(groceries)).toEqual({ moved: "- [ ] Groceries\n  - oat milk\n  - [ ] eggs", rest: "☕️ plans\n- Offsite\n\n- [ ] Call mom" });
	const eggs = text.indexOf("eggs");
	expect(taking(eggs)).toEqual({ moved: "- [ ] eggs", rest: "☕️ plans\n- [ ] Groceries\n  - oat milk\n- Offsite\n\n- [ ] Call mom" });
	const milkEnd = text.indexOf("oat milk\n") + "oat milk\n".length;
	expect(taking(3, milkEnd)?.moved).toBe("☕️ plans\n- [ ] Groceries\n  - oat milk\n  - [ ] eggs");
	expect(taking(text.indexOf("Call mom"))?.rest).toBe("☕️ plans\n- [ ] Groceries\n  - oat milk\n  - [ ] eggs\n- Offsite\n");
	expect(taking(text.indexOf("\n\n") + 1)).toBeUndefined();
	expect(blockAt("Only line", 0, 0)).toEqual({ text: "Only line", from: 0, to: 9 });
});

test("journal lines keep open to-dos with their nested lines, done to-dos, ✱ lines and linking lines", () => {
	const day = "# Friday 2026\n\n- [ ] Plan\n  - step\n- [x] Done\n- ✱ Big\n- plain ✱ star\n- See [[Note]]\n- plain\n\n# Thursday 2025\n\n- ✱ Old";
	expect(journalLines(day)).toEqual([
		{ year: 2026, line: 0, lines: ["- [ ] Plan", "  - step"] },
		{ year: 2026, line: 2, lines: ["- [x] Done"] },
		{ year: 2026, line: 3, lines: ["- ✱ Big"] },
		{ year: 2026, line: 5, lines: ["- See [[Note]]"] },
		{ year: 2025, line: 0, lines: ["- ✱ Old"] },
	]);
});
