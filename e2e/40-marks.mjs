// The marks feature on Friday 2026-12-11: ○ ✱ and the task circle in live preview and in reading view, ticking with a tap on the
// circle, and the four commands (and the "Mark" menu item) on a scratch note. Every note this scenario touches is put back.
// Screenshots go to `.amp/in/artifacts/marks/` (`<live|reading>-<today|nested>-<desktop|mobile>.png`, and a `zoom-` crop of each).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { repo } from "../scripts/lib/obsidian.mjs";

const SCRATCH = "Scratch marks.md";
const TODAY = "Daily/12-11.md";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LONG = "a long line that wraps around because it is long enough to need more than one line on a phone";
const NESTED = [
	`- [ ] Open task, ${LONG}`,
	`- [x] Done task, ${LONG}`,
	`- ○ Event, ${LONG}`,
	`- ✱ Important, ${LONG}`,
	`- Note, ${LONG}`,
	"\t- [ ] Nested task",
	"\t- ○ Nested event",
	"\t- ✱ Nested important",
	"\t- Nested note",
	"\t\t- [x] Deeper done task",
	"\t\t- ○ Deeper event",
	"\t\t- ✱ Deeper important",
	"\t\t- Deeper note",
	"",
].join("\n");

export default async function (obs, t) {
	const device = obs.mobile ? "mobile" : "desktop";
	const shots = join(repo, ".amp/in/artifacts/marks");
	mkdirSync(shots, { recursive: true });
	const view = "app.workspace.getLeavesOfType('markdown')[0].view";
	const read = (path) => obs.eval(`app.vault.read(app.vault.getFileByPath(${JSON.stringify(path)}))`);
	const restore = (path, content) => obs.eval(`app.vault.process(app.vault.getFileByPath(${JSON.stringify(path)}), () => ${JSON.stringify(content)})`);
	const open = (path, mode) =>
		obs.eval(`(async () => {
			const leaf = app.workspace.getLeaf(false);
			await leaf.setViewState({ type: 'markdown', state: { file: ${JSON.stringify(path)}, mode: ${JSON.stringify(mode)}, source: false }, active: true });
			app.workspace.setActiveLeaf(leaf, { focus: true });
			await new Promise((r) => setTimeout(r, 1200));
			return true;
		})()`);
	/** Writes the open editor's text to its file now, so the file can be read. */
	const flush = () => obs.eval(`${view}.save().then(() => true)`);
	/** Runs editor code in the renderer; `editor` is the active note's editor. */
	const ed = (js) => obs.eval(`(() => { const editor = app.workspace.activeEditor.editor; ${js}; return true; })()`);
	const editorText = () => obs.eval(`app.workspace.activeEditor.editor.getValue()`);
	const fileText = async (path) => (await flush(), read(path));

	/** A real mouse click (what a tap becomes), as the DevTools protocol sends it. */
	async function tap(x, y, button = "left") {
		await obs.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
		await obs.cdp("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button, clickCount: 1 });
		await obs.cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button, clickCount: 1 });
	}
	/** The middle of the element `js` finds, for a tap. */
	const centerOf = (js) => obs.eval(`(() => { const r = (${js}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
	/** Saves a screenshot of the vault window, or of one rectangle of it enlarged 4 times so the shapes can be judged. */
	async function shot(name, rect) {
		const { data } = await obs.cdp("Page.captureScreenshot", { format: "png", ...(rect ? { clip: { ...rect, scale: 4 } } : {}) });
		writeFileSync(join(shots, `${name}.png`), Buffer.from(data, "base64"));
	}

	/**
	 * What is on screen for each list item of the open note: its mark's kind and size, where the mark's center and the first
	 * letter of its text are (from the item's left edge), and its box. In live preview an item is a `.cm-line`, in reading view an `li`.
	 */
	const items = () =>
		obs.eval(`(() => {
			const view = ${view};
			const live = view.getMode() === 'source';
			const rows = [...view.contentEl.querySelectorAll(live ? '.cm-content .HyperMD-list-line' : '.markdown-preview-sizer li')];
			const num = (v) => parseFloat(v) || 0;
			const root = view.contentEl.querySelector(live ? '.cm-content' : '.markdown-preview-sizer').getBoundingClientRect();
			return rows.map((row) => {
				const box = row.getBoundingClientRect();
				const input = row.querySelector(live ? '.task-list-item-checkbox' : ':scope > input');
				const bullet = row.querySelector(live ? '.list-bullet' : ':scope > .list-bullet');
				let kind, size, center;
				if (input) {
					const r = input.getBoundingClientRect(), style = getComputedStyle(input);
					kind = style.webkitMaskImage.includes('M28 52') ? 'done' : 'task';
					size = num(style.webkitMaskSize);
					center = r.left + r.width / 2;
				} else {
					const after = getComputedStyle(bullet, '::after'), mask = after.webkitMaskImage;
					const tx = after.transform === 'none' ? 0 : num(after.transform.split(',')[4]);
					kind = mask.includes('M50 10.8') ? 'event' : mask.includes('M50 5.6') ? 'important' : 'note';
					size = num(after.width);
					center = bullet.getBoundingClientRect().left + num(after.left) + num(after.marginLeft) + tx + num(after.width) / 2;
				}
				// The first letter of the text: skip the bullet, the checkbox and the stored glyph, which must be hidden.
				const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
				let textLeft = null, glyphWidth = null;
				for (let node; (node = walker.nextNode()); ) {
					const parent = node.parentElement;
					if (parent.closest('.fn-mark-glyph')) { const r = document.createRange(); r.selectNodeContents(node); glyphWidth = r.getBoundingClientRect().width; continue; }
					if (parent.closest('.list-bullet, .cm-formatting-list, .task-list-label') || node.data.trim() === '') continue;
					const at = node.data.search(/\\S/), r = document.createRange();
					r.setStart(node, at); r.setEnd(node, at + 1);
					textLeft = r.getBoundingClientRect().left;
					break;
				}
				return { text: row.textContent.trim().slice(0, 14), kind, size, center: center - box.left, abs: center - root.left, textStart: textLeft === null ? null : textLeft - box.left, glyphWidth, height: box.height, lineHeight: num(getComputedStyle(row).lineHeight) || 24, rect: { x: box.left, y: box.top, width: box.width, height: box.height } };
			});
		})()`);

	const near = (a, b, tolerance, message) => t.check(Math.abs(a - b) <= tolerance, `${message}: ${a} and ${b} differ by more than ${tolerance}`);

	/** Checks that items show the kinds in `kinds`, in that order, with their marks in one column and their text starting at one place. */
	function checkColumn(rows, kinds, where) {
		t.check(rows.length >= kinds.length, `${where}: only ${rows.length} list items on screen`);
		kinds.forEach((kind, i) => {
			t.check(rows[i].kind === kind, `${where}: item ${i} (${rows[i].text}) draws a ${rows[i].kind}, expected ${kind}`);
			if (kind !== "note") t.check(Math.abs(rows[i].size - 12.8) < 1.5, `${where}: the ${kind} mark is ${rows[i].size}px, not about 12.8px`);
			if (rows[i].glyphWidth !== null) t.check(rows[i].glyphWidth === 0, `${where}: the stored ${kind} characters still take ${rows[i].glyphWidth}px`);
			near(rows[i].center, rows[0].center, 1, `${where}: the ${kind} mark is not in the same column as the ${kinds[0]}`);
			near(rows[i].textStart, rows[0].textStart, 1.6, `${where}: the ${kind} text does not start where the ${kinds[0]} text starts`);
		});
	}

	let original;
	try {
		await obs.eval(`app.vault.create(${JSON.stringify(SCRATCH)}, ${JSON.stringify(NESTED)}).then(() => true)`);
		original = await read(TODAY);
		await obs.eval(`(async () => { for (let i = 0; i < 100 && !app.vault.getMarkdownFiles().every((f) => app.metadataCache.getFileCache(f)); i++) await new Promise((r) => setTimeout(r, 100)); return true; })()`);

		for (const [mode, name] of [["source", "live"], ["preview", "reading"]]) {
			await t.step(`${device}, ${name}: each kind of line on today's note shows its mark`, async () => {
				await open(TODAY, mode);
				const rows = await items();
				// 12-11 holds ✱, a done task, ○ and a plain note, in that order, then two plain notes under Evening.
				checkColumn(rows, ["important", "done", "event", "note"], `today in ${name}`);
				t.check(rows.slice(4, 6).every((row) => row.kind === "note"), `${name}: the notes under Evening are not plain bullets`);
				await shot(`${name}-today-${device}`);
				const r = rows[0].rect;
				await shot(`zoom-${name}-today-${device}`, { x: Math.max(0, r.x - 36), y: r.y - 4, width: 340, height: rows[3].rect.y + rows[3].rect.height - r.y + 8 });
			});

			await t.step(`${device}, ${name}: nested lists line up, and a wrapped line keeps its mark on the first line`, async () => {
				await open(SCRATCH, mode);
				const rows = await items();
				checkColumn(rows, ["task", "done", "event", "important", "note"], `top level in ${name}`);
				checkColumn(rows.slice(5, 9), ["task", "event", "important", "note"], `nested in ${name}`);
				checkColumn(rows.slice(9, 13), ["done", "event", "important", "note"], `deeper in ${name}`);
				const step = rows[5].abs - rows[0].abs;
				t.check(step > 10, `each level moves right (first step ${step}px)`);
				near(rows[9].abs - rows[5].abs, step, 1.5, `${name}: nested levels are not evenly spaced`);
				// A live line is one `.cm-line`, so it must be taller than one line. (Reading view's `li` holds its nested items.)
				if (mode === "source") for (const row of rows.slice(0, 5)) t.check(row.height > 1.6 * row.lineHeight, `${row.text} should wrap over two lines (height ${row.height})`);
				await shot(`${name}-nested-${device}`);
				const r = rows[0].rect;
				await shot(`zoom-${name}-nested-${device}`, { x: Math.max(0, r.x - 36), y: r.y - 4, width: 360, height: Math.min(rows[12].rect.y + rows[12].rect.height - r.y + 8, 400) });
			});
		}

		await t.step(`${device}, live: the raw characters show while the cursor is on the marker`, async () => {
			await open(SCRATCH, "source");
			const lineState = (line) =>
				obs.eval(`(() => { const row = [...${view}.contentEl.querySelectorAll('.cm-content .cm-line')][${line}]; return { glyph: !!row.querySelector('.fn-mark-glyph'), marked: /fn-mark-/.test(row.className), text: row.textContent.slice(0, 8) }; })()`);
			await ed(`editor.setCursor({ line: 2, ch: 3 })`); // between the ○ and its space
			await sleep(400);
			const on = await lineState(2);
			t.check(!on.glyph && !on.marked && on.text.startsWith("- ○"), `the cursor is on the event line, so its marker shows raw: ${JSON.stringify(on)}`);
			await ed(`editor.setCursor({ line: 4, ch: 8 })`);
			await sleep(400);
			const off = await lineState(2);
			t.check(off.glyph && off.marked, `the cursor left, so the mark is back: ${JSON.stringify(off)}`);
		});

		for (const [mode, name] of [["source", "live"], ["preview", "reading"]]) {
			await t.step(`${device}, ${name}: tapping the circle ticks and unticks the task in the file`, async () => {
				await open(TODAY, mode);
				const line = async () => {
					await flush();
					await sleep(300);
					return (await read(TODAY)).split("\n")[3];
				};
				const tapCircle = async () => {
					const at = await centerOf(`${view}.contentEl.querySelector('.markdown-' + (${view}.getMode() === 'preview' ? 'reading' : 'source') + '-view .task-list-item-checkbox')`);
					await tap(at.x, at.y);
				};
				t.check((await line()) === "- [x] Back up the photos", "the fixture line starts done");
				await tapCircle();
				t.check((await line()) === "- [ ] Back up the photos", `after the first tap the file holds: ${await line()}`);
				t.check((await items())[1].kind === "task", "the circle is now an outline");
				await tapCircle();
				t.check((await line()) === "- [x] Back up the photos", `after the second tap the file holds: ${await line()}`);
				t.check((await items())[1].kind === "done", "the circle is a disc again");
				await restore(TODAY, original);
			});
		}

		// The commands, on the scratch note, which now holds plain lines.
		const PLAIN = "alpha\nbeta\ngamma\n";
		const setText = async (text) => {
			await ed(`editor.setValue(${JSON.stringify(text)})`);
			await flush();
		};
		const run = (id) => obs.eval(`app.commands.executeCommandById('forever-notes:${id}') || true`);
		const cases = [
			["mark-task", "- [ ] "],
			["mark-event", "- ○ "],
			["mark-note", "- "],
			["mark-important", "- ✱ "],
		];
		/** What a second press leaves: the plain note's "- " for a mark, and the bare text for a note. */
		const undone = (id) => (id === "mark-note" ? "" : "- ");

		await t.step(`${device}: the four commands exist, each with an icon`, async () => {
			const found = await obs.eval(`['mark-task', 'mark-event', 'mark-note', 'mark-important'].map((id) => { const c = app.commands.commands['forever-notes:' + id]; return c && { name: c.name, icon: c.icon }; })`);
			t.check(found.every((c) => c && c.name && c.icon), `commands: ${JSON.stringify(found)}`);
		});

		await open(SCRATCH, "source");
		await t.step(`${device}: each command turns a plain line into its marker, puts the caret at the end, and again turns it back`, async () => {
			for (const [id, marker] of cases) {
				await setText(PLAIN);
				await ed(`editor.setCursor({ line: 0, ch: 2 })`);
				await run(id);
				let text = await fileText(SCRATCH);
				t.check(text === `${marker}alpha\nbeta\ngamma\n`, `${id} on "alpha": the file holds ${JSON.stringify(text)}`);
				const caret = await obs.eval(`app.workspace.activeEditor.editor.getCursor()`);
				t.check(caret.line === 0 && caret.ch === marker.length + 5, `${id}: the caret is at ${JSON.stringify(caret)}, expected the end of the line`);
				await run(id);
				text = await fileText(SCRATCH);
				t.check(text === `${undone(id)}alpha\nbeta\ngamma\n`, `${id} again: the file holds ${JSON.stringify(text)}`);
			}
		});

		await t.step(`${device}: undo restores the text in one step`, async () => {
			for (const [id] of cases) {
				await setText(PLAIN);
				await ed(`editor.setCursor({ line: 1, ch: 1 })`);
				await sleep(700); // a pause, so the editor's history does not merge this edit with the one before
				await run(id);
				t.check((await editorText()) !== PLAIN, `${id} changed nothing`);
				await ed(`editor.undo()`);
				t.check((await editorText()) === PLAIN, `undo after ${id} left ${JSON.stringify(await editorText())}`);
			}
		});

		await t.step(`${device}: a selection of three lines changes all three, and again changes them back`, async () => {
			for (const [id, marker] of cases) {
				await setText("alpha\nbeta\ngamma\ndelta\n");
				// From the middle of "alpha" to the middle of "gamma": three lines. "delta" is not touched.
				await ed(`editor.setSelection({ line: 0, ch: 2 }, { line: 2, ch: 3 })`);
				await run(id);
				let text = await fileText(SCRATCH);
				t.check(text === `${marker}alpha\n${marker}beta\n${marker}gamma\ndelta\n`, `${id} on three lines: ${JSON.stringify(text)}`);
				await run(id);
				const back = undone(id);
				text = await fileText(SCRATCH);
				t.check(text === `${back}alpha\n${back}beta\n${back}gamma\ndelta\n`, `${id} again on three lines: ${JSON.stringify(text)}`);
			}
		});

		await t.step(`${device}: the editor menu has one "Mark" item with the four marks, and Event marks the line`, async () => {
			await setText("alpha\nbeta\n");
			await ed(`editor.setCursor({ line: 0, ch: 1 })`);
			if (obs.mobile) {
				// Emulated mobile shows no menu for a long press, so fire Obsidian's own `editor-menu` event at a menu that records its items.
				const seen = await obs.eval(`(() => {
					const make = () => { const menu = { items: [], addItem(cb) { const item = { title: '', icon: '', setTitle(x) { this.title = x; return this; }, setIcon(x) { this.icon = x; return this; }, setSubmenu() { this.sub = make(); return this.sub; }, onClick(f) { this.click = f; return this; } }; this.items.push(item); cb(item); return this; } }; return menu; };
					const menu = make(), view = ${view};
					app.workspace.trigger('editor-menu', menu, view.editor, view);
					const mark = menu.items.filter((i) => i.title === 'Mark');
					const sub = mark[0] && (mark[0].sub ?? menu);
					const names = sub ? sub.items.map((i) => i.title) : [];
					sub.items.find((i) => i.title === 'Event').click();
					return { marks: mark.length, names };
				})()`);
				t.check(seen.marks === 1, `the menu has ${seen.marks} "Mark" items`);
				for (const title of ["Task", "Event", "Note", "Important"]) t.check(seen.names.includes(title), `the Mark item lists ${title}: ${JSON.stringify(seen.names)}`);
			} else {
				const line = await centerOf(`${view}.contentEl.querySelector('.cm-content .cm-line')`);
				await tap(line.x - 40, line.y, "right");
				await sleep(600);
				const titles = () => obs.eval(`[...document.querySelectorAll('.menu .menu-item')].map((e) => e.querySelector('.menu-item-title')?.textContent)`);
				const item = (title) => `[...document.querySelectorAll('.menu .menu-item')].find((e) => e.querySelector('.menu-item-title')?.textContent === '${title}')`;
				const first = await titles();
				t.check(first.filter((x) => x === "Mark").length === 1, `the menu has one "Mark" item: ${JSON.stringify(first)}`);
				const mark = await centerOf(item("Mark"));
				await tap(mark.x, mark.y);
				await sleep(700);
				const second = await titles();
				for (const title of ["Task", "Event", "Note", "Important"]) t.check(second.includes(title), `the Mark item lists ${title}: ${JSON.stringify(second)}`);
				const event = await centerOf(item("Event"));
				await tap(event.x, event.y);
				await sleep(500);
				await obs.eval(`(document.querySelectorAll('.menu').forEach((m) => m.remove()), true)`);
			}
			const text = await fileText(SCRATCH);
			t.check(text === "- ○ alpha\nbeta\n", `Event from the menu left: ${JSON.stringify(text)}`);
		});
	} finally {
		await obs.eval(`(async () => { const f = app.vault.getFileByPath(${JSON.stringify(SCRATCH)}); if (f) await app.vault.delete(f); return true; })()`).catch(() => {});
		if (original !== undefined) await restore(TODAY, original).catch(() => {});
	}
}
