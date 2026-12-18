// The day feature on Friday 2026-12-11: the week strip, the open tasks of earlier days, Tomorrow, today's heading, and
// earlier years folded. Expected values come from the note files themselves, not from the plugin. Every note a step
// writes is put back at the end of that step. Screenshots go to the shots folder as `day-<what>-<desktop|mobile>.png`.
const PLUGIN = "app.plugins.getPlugin('forever-notes')";

/** The `- [ ]` lines of a day file's `year` section, without their marker. */
function openLines(content, year) {
	const lines = content.split("\n");
	const at = lines.findIndex((line) => new RegExp(`^# [A-Za-z]+day ${year}$`).test(line));
	if (at < 0) return [];
	const end = lines.findIndex((line, index) => index > at && line.startsWith("# "));
	return lines.slice(at + 1, end < 0 ? undefined : end).filter((line) => line.startsWith("- [ ] ")).map((line) => line.slice(6));
}

/** True when a day file's `year` section has any text under its heading. */
function hasText(content, year) {
	const lines = content.split("\n");
	const at = lines.findIndex((line) => new RegExp(`^# [A-Za-z]+day ${year}$`).test(line));
	if (at < 0) return false;
	const end = lines.findIndex((line, index) => index > at && line.startsWith("# "));
	return lines.slice(at + 1, end < 0 ? undefined : end).some((line) => line.trim() !== "");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n) => String(n).padStart(2, "0");

export default async function (obs, t) {
	const device = obs.mobile ? "mobile" : "desktop";
	const json = JSON.stringify;
	const read = (path) => obs.eval(`(async () => { const f = app.vault.getFileByPath(${json(path)}); return f ? app.vault.read(f) : null; })()`);
	const restore = (path, content) => obs.eval(`app.vault.process(app.vault.getFileByPath(${json(path)}), () => ${json(content)}).then(() => true)`);
	const setClock = (time) => obs.eval(`(() => { ${PLUGIN}.test.clock.set(${json(time)}); return true; })()`);
	const sleep = (ms) => obs.eval(`new Promise((r) => setTimeout(() => r(true), ${ms}))`);
	/** Opens a note in the one markdown leaf, in live preview (`source`) or reading view (`preview`), and lets it settle. */
	const open = (path, mode = "source") =>
		obs.eval(`(async () => {
			const leaf = app.workspace.getLeavesOfType('markdown')[0] ?? app.workspace.getLeaf(false);
			await leaf.setViewState({ type: 'markdown', state: { file: ${json(path)}, mode: ${json(mode)}, source: false }, active: true });
			app.workspace.setActiveLeaf(leaf, { focus: true });
			await new Promise((r) => setTimeout(r, 1200));
			return app.workspace.getActiveFile()?.path;
		})()`);
	/** Waits up to 5 s for a renderer expression to be truthy, and returns its last value. */
	const until = (js) =>
		obs.eval(`(async () => {
			let value;
			for (let i = 0; i < 50; i++) { value = await (${js}); if (value) break; await new Promise((r) => setTimeout(r, 100)); }
			return value;
		})()`);
	// The visible copy of a panel: Obsidian keeps the hidden mode's copy too.
	const PANEL = (id) => `[...app.workspace.getLeavesOfType('markdown')[0].view.contentEl.querySelectorAll('[data-panel="${id}"]')].find((el) => el.getBoundingClientRect().width > 0)`;
	const week = () =>
		obs.eval(`(() => {
			const panel = ${PANEL("day.week")};
			return panel ? [...panel.querySelectorAll('.fn-day-weekday')].map((b) => ({
				name: b.querySelector('.fn-day-weekday-name').textContent,
				day: Number(b.querySelector('.fn-day-weekday-number').textContent),
				dot: b.querySelector('.fn-day-dot').classList.contains('is-written'),
				shown: b.classList.contains('is-shown'),
				today: b.classList.contains('is-today'),
			})) : null;
		})()`);
	const tasks = () =>
		obs.eval(`(() => {
			const panel = ${PANEL("day.open-tasks")};
			return panel ? { label: panel.querySelector('.fn-day-label')?.textContent ?? null, rows: [...panel.querySelectorAll('.fn-day-task')].map((r) => r.querySelector('.fn-day-when').textContent + ' ' + r.querySelector('.fn-day-task-text').textContent) } : null;
		})()`);
	const tomorrow = () =>
		obs.eval(`(() => {
			const panel = ${PANEL("day.tomorrow")};
			return panel ? { label: panel.querySelector('.fn-day-label')?.textContent, body: panel.querySelector('.fn-day-tomorrow-body')?.innerText.trim() } : null;
		})()`);
	/** Whether some element on screen in the view shows `text`. Folded text is not on screen. */
	const showing = (text) =>
		obs.eval(`(() => {
			const root = app.workspace.getLeavesOfType('markdown')[0].view.contentEl;
			const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				if (!node.textContent.includes(${json(text)})) continue;
				const box = node.parentElement.getBoundingClientRect();
				if (box.width > 0 && box.height > 0 && node.parentElement.checkVisibility()) return true;
			}
			return false;
		})()`);
	const scroll = (where) =>
		obs.eval(`(async () => {
			const view = app.workspace.getLeavesOfType('markdown')[0].view;
			const scroller = view.getMode() === 'preview' ? view.contentEl.querySelector('.markdown-reading-view .markdown-preview-view') : view.contentEl.querySelector('.cm-scroller');
			scroller.scrollTop = ${where === "bottom" ? "scroller.scrollHeight" : "0"};
			await new Promise((r) => setTimeout(r, 500));
			return true;
		})()`);

	await until(`app.vault.getMarkdownFiles().every((f) => app.metadataCache.getFileCache(f))`);

	await t.step(`${device}: the week strip runs Mon to Sun, dots the days written in 2026, and opens a day in the same leaf`, async () => {
		// [day note, its week's Monday as [month index, day], the day it shows]
		for (const [path, [month, monday], shownDay] of [["Daily/12-11.md", [11, 7], 11], ["Daily/12-02.md", [10, 30], 2]]) {
			await open(path);
			const days = await week();
			const dates = Array.from({ length: 7 }, (_, i) => new Date(2026, month, monday + i));
			const expected = [];
			for (const date of dates) {
				const content = await read(`Daily/${pad(date.getMonth() + 1)}-${pad(date.getDate())}.md`);
				expected.push({ day: date.getDate(), dot: content !== null && hasText(content, 2026), shown: date.getDate() === shownDay });
			}
			t.check(days?.map((d) => d.name).join(" ") === "Mon Tue Wed Thu Fri Sat Sun", `${path} weekdays: ${json(days)}`);
			t.check(json(days.map(({ day, dot, shown }) => ({ day, dot, shown }))) === json(expected), `${path}: ${json(days)} expected ${json(expected)}`);
			const written = await obs.eval(`[...${PLUGIN}.journal.daysWritten(2026)]`);
			t.check(dates.every((date, i) => written.includes(`Daily/${pad(date.getMonth() + 1)}-${pad(date.getDate())}.md`) === days[i].dot), "dots differ from daysWritten");
			if (path.endsWith("12-11.md")) {
				t.check(!days[5].dot && days[3].dot, "12-12 has only an empty heading, 12-10 has text");
				await scroll("top");
				await obs.screenshot(`day-today-live-${device}`);
			} else await obs.screenshot(`day-older-live-${device}`);
		}
		await open("Daily/12-11.md");
		const leaves = await obs.eval(`app.workspace.getLeavesOfType('markdown').length`);
		await obs.eval(`(() => { ${PANEL("day.week")}.querySelectorAll('.fn-day-weekday')[3].click(); return true; })()`);
		const now = await until(`app.workspace.getActiveFile()?.path === 'Daily/12-10.md' && app.workspace.getActiveFile().path`);
		t.check(now === "Daily/12-10.md", `tapping Thursday opened ${now}`);
		t.check((await obs.eval(`app.workspace.getLeavesOfType('markdown').length`)) === leaves, "it opened in a new leaf");
	});

	await t.step(`${device}: today lists exactly the open tasks of the 30 days before it, and other days do not`, async () => {
		const expected = [];
		for (let back = 30; back >= 1; back--) {
			const date = new Date(2026, 11, 11 - back);
			const content = await read(`Daily/${pad(date.getMonth() + 1)}-${pad(date.getDate())}.md`);
			for (const text of content ? openLines(content, 2026) : []) expected.push(`${MONTHS[date.getMonth()]} ${date.getDate()} ${text}`);
		}
		const days = [...new Set(expected.map((row) => row.split(" ").slice(0, 2).join(" ")))];
		t.check(json(days) === json(["Nov 14", "Nov 22", "Dec 2", "Dec 8", "Dec 10"]), `the fixture's open tasks moved: ${days}`);
		await open("Daily/12-11.md");
		const seen = await until(`(${PANEL("day.open-tasks")})?.querySelector('.fn-day-task')`).then(tasks);
		t.check(json(seen?.rows) === json(expected), `rows: ${json(seen)} expected ${json(expected)}`);
		t.check(seen.label === `Open from earlier days · ${expected.length}`, `label: ${seen.label}`);
		await open("Daily/12-10.md");
		t.check((await tasks()) === null, "a day that is not today lists open tasks");
	});

	await t.step(`${device}: ticking a task changes only its line and takes it off the list`, async () => {
		await open("Daily/12-11.md");
		const before = await until(`(${PANEL("day.open-tasks")})?.querySelector('.fn-day-task')`).then(tasks);
		const row = before.rows[1];
		const month = MONTHS.indexOf(row.split(" ")[0]) + 1;
		const path = `Daily/${pad(month)}-${pad(Number(row.split(" ")[1]))}.md`;
		const text = row.split(" ").slice(2).join(" ");
		const content = await read(path);
		try {
			await obs.eval(`(() => { ${PANEL("day.open-tasks")}.querySelectorAll('.fn-day-tick')[1].click(); return true; })()`);
			const after = await until(`(async () => { const p = ${PANEL("day.open-tasks")}; return p && p.querySelectorAll('.fn-day-task').length === ${before.rows.length - 1}; })()`).then(tasks);
			t.check(json(after.rows) === json(before.rows.filter((r) => r !== row)) && after.label === `Open from earlier days · ${before.rows.length - 1}`, `after: ${json(after)}`);
			const [a, b] = [content.split("\n"), (await read(path)).split("\n")];
			const changed = a.flatMap((line, index) => (line === b[index] ? [] : [index]));
			t.check(a.length === b.length && changed.length === 1 && a[changed[0]] === `- [ ] ${text}` && b[changed[0]] === `- [x] ${text}`, `${path} changed lines ${changed}: ${json(b[changed[0]])}`);
		} finally {
			await restore(path, content);
		}
		const back = await until(`(async () => { const p = ${PANEL("day.open-tasks")}; return p && p.querySelectorAll('.fn-day-task').length === ${before.rows.length}; })()`);
		t.check(back === true, "the task did not come back after its file was put back");
		await obs.eval(`(() => { ${PANEL("day.open-tasks")}.querySelector('.fn-day-task-open').click(); return true; })()`);
		const opened = await until(`app.workspace.getActiveFile()?.path !== 'Daily/12-11.md' && app.workspace.getActiveFile()?.path`);
		t.check(opened === "Daily/11-14.md", `tapping the oldest task opened ${opened}`);
	});

	await t.step(`${device}: Tomorrow shows 12-12's empty section, follows its text, and opens it`, async () => {
		await open("Daily/12-11.md");
		const empty = await until(`(${PANEL("day.tomorrow")})?.querySelector('.fn-day-label')`).then(tomorrow);
		t.check(empty?.label === "Tomorrow · Saturday 12" && empty.body === "", json(empty));
		await scroll("bottom");
		await obs.screenshot(`day-today-live-bottom-${device}`);
		const path = "Daily/12-12.md";
		const content = await read(path);
		try {
			await obs.eval(`app.vault.process(app.vault.getFileByPath(${json(path)}), (c) => c + '\\n\\n- [ ] Pick up the bike\\n- ○ Market at 10\\n').then(() => true)`);
			const written = await until(`(${PANEL("day.tomorrow")})?.innerText.includes('Market at 10')`).then(tomorrow);
			t.check(written?.body === "Pick up the bike\nMarket at 10", `after writing: ${json(written)}`);
			t.check((await obs.eval(`(${PANEL("day.tomorrow")}).querySelectorAll('input[type=checkbox]').length`)) === 1, "the to-do shows as a checkbox");
			// Tomorrow draws the same marks as the note: the to-do as the circle, the event as the triangle instead of a dot.
			const marks = await obs.eval(`(() => {
				const panel = ${PANEL("day.tomorrow")};
				const event = panel.querySelector('li.fn-mark-event');
				return {
					task: getComputedStyle(panel.querySelector('.task-list-item-checkbox')).maskImage.includes('circle'),
					event: !!event && getComputedStyle(event).listStyleType === 'none' && getComputedStyle(event, '::before').maskImage.includes('path'),
				};
			})()`);
			t.check(marks.task && marks.event, `Tomorrow's marks: ${json(marks)}`);
		} finally {
			await restore(path, content);
		}
		await obs.eval(`(() => { ${PANEL("day.tomorrow")}.querySelector('.fn-day-tomorrow').click(); return true; })()`);
		const opened = await until(`app.workspace.getActiveFile()?.path === ${json(path)} && app.workspace.getActiveFile().path`);
		t.check(opened === path, `tapping Tomorrow opened ${opened}`);
		t.check((await read(path)) === content, "opening tomorrow changed its file");
		t.check((await tomorrow()) === null, "tomorrow's own note shows a Tomorrow panel");
	});

	await t.step(`${device}: on Dec 31, Tomorrow is Jan 1 of the next year`, async () => {
		const today = await read("Daily/12-31.md");
		try {
			await setClock("2026-12-31T12:00:00");
			await open("Daily/12-31.md");
			const seen = await until(`(${PANEL("day.tomorrow")})?.querySelector('.fn-day-label')`).then(tomorrow);
			// 01-01 has a 2026 section and no 2027 one.
			t.check(seen?.label === "Tomorrow · Friday 1" && seen.body === "", json(seen));
		} finally {
			await obs.eval(`(() => { app.workspace.detachLeavesOfType('markdown'); return true; })()`);
			await setClock("2026-12-11T12:00:00");
			await restore("Daily/12-31.md", today);
		}
	});

	// The plugin checks the day once a minute, so this step waits up to 65 s.
	await t.step(`${device}: past midnight, today's panels leave yesterday's note within a minute`, async () => {
		try {
			await setClock("2026-12-11T23:59:00");
			await open("Daily/12-11.md");
			const before = await until(`(${PANEL("day.tomorrow")})?.querySelector('.fn-day-label')`).then(tomorrow);
			t.check(before?.label === "Tomorrow · Saturday 12" && (await tasks()) !== null, `before midnight: ${json(before)}`);
			await setClock("2026-12-12T00:01:00");
			let gone = false;
			for (let i = 0; i < 65 && !gone; i++) gone = (await sleep(1000)) && (await tomorrow()) === null;
			t.check(gone, "Tomorrow is still on 12-11 a minute after midnight");
			t.check((await tasks()) === null, "the open tasks are still on 12-11 after midnight");
			const days = await week();
			t.check(json(days?.filter((d) => d.today).map((d) => d.day)) === "[12]", `the week strip's today: ${json(days)}`);
		} finally {
			await obs.eval(`(() => { app.workspace.detachLeavesOfType('markdown'); return true; })()`);
			await setClock("2026-12-11T12:00:00");
		}
	});

	// Today's heading is written with the first input, as Markup does it. Until then live preview shows where it goes.
	const PLACEHOLDER = `[...app.workspace.getLeavesOfType('markdown')[0].view.contentEl.querySelectorAll('.fn-day-placeholder')].find((el) => el.getBoundingClientRect().height > 0)`;
	const placeholder = () => obs.eval(`(() => { const el = ${PLACEHOLDER}; return el ? el.innerText.trim() : null; })()`);
	const editorText = () => obs.eval(`app.workspace.getLeavesOfType('markdown')[0].view.editor.getValue()`);
	/** Types as the keyboard does, into the focused editor. */
	const type = (text) => obs.cdp("Input.insertText", { text }).then(() => sleep(400));
	// Obsidian saves an editor's text about two seconds after a change.
	const SAVED = 2500;

	await t.step(`${device}: opening today's file without its heading writes nothing, and shows where the heading goes`, async () => {
		const path = "Daily/12-13.md";
		const before = await read(path);
		try {
			await setClock("2026-12-13T09:00:00");
			await open(path);
			t.check((await placeholder()) === "Sunday 2026", `placeholder: ${json(await placeholder())}`);
			const cursor = await obs.eval(`(() => { const e = app.workspace.activeEditor.editor; return { at: e.posToOffset(e.getCursor()), focused: e.hasFocus() }; })()`);
			t.check(cursor.at === 0 && cursor.focused, `the cursor does not wait where the heading goes: ${json(cursor)}`);
			await scroll("top");
			await obs.screenshot(`day-heading-placeholder-${device}`);
			await open(path, "preview");
			t.check((await placeholder()) === null, "reading view shows the placeholder");
			await open("Daily/12-12.md");
			await open(path);
			await sleep(SAVED);
			t.check((await read(path)) === before, `opening changed the file: ${json(await read(path))}`);
		} finally {
			await obs.eval(`(() => { app.workspace.detachLeavesOfType('markdown'); return true; })()`);
			await setClock("2026-12-11T12:00:00");
			await restore(path, before);
		}
	});

	await t.step(`${device}: a today file Daily notes just made empty stays empty`, async () => {
		const path = "Daily/10-30.md";
		try {
			await setClock("2026-10-30T08:00:00");
			// What Obsidian's Daily notes plugin does: create the empty file, then open it.
			await obs.eval(`(async () => { const file = await app.vault.create(${json(path)}, ''); await app.workspace.getLeaf(false).openFile(file); return true; })()`);
			await sleep(1200);
			t.check((await placeholder()) === "Friday 2026", `placeholder: ${json(await placeholder())}`);
			await sleep(SAVED);
			t.check((await read(path)) === "", `content: ${json(await read(path))}`);
		} finally {
			await obs.eval(`(async () => { app.workspace.detachLeavesOfType('markdown'); await app.vault.delete(app.vault.getFileByPath(${json(path)})); return true; })()`);
			await setClock("2026-12-11T12:00:00");
		}
	});

	// A plugin that loads finds today's note already open, as at app start. Its clock is the real one then, so this uses the real today.
	await t.step(`${device}: loading the plugin with today's note open writes nothing, empty or with only older years`, async () => {
		const path = await obs.eval(`(() => { const d = new Date(); return 'Daily/' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + '.md'; })()`);
		const original = await read(path);
		try {
			for (const content of ["", "# Thursday 2025\n\n- older\n"]) {
				await obs.eval(`(async () => {
					const file = app.vault.getFileByPath(${json(path)}) ?? (await app.vault.create(${json(path)}, ''));
					await app.vault.modify(file, ${json(content)});
					await app.workspace.getLeaf(false).openFile(file);
					await new Promise((r) => setTimeout(r, 800));
					await app.plugins.disablePlugin('forever-notes');
					await app.plugins.enablePlugin('forever-notes');
					await new Promise((r) => setTimeout(r, ${SAVED + 1000}));
					return true;
				})()`);
				t.check((await read(path)) === content, `${path} after loading: ${json(await read(path))}`);
				t.check((await obs.eval(`!!(${PLACEHOLDER})`)) === true, `${path}: no placeholder after loading`);
			}
		} finally {
			await obs.eval(`(() => { app.workspace.detachLeavesOfType('markdown'); ${PLUGIN}.test.clock.set("2026-12-11T12:00:00"); return true; })()`);
			if (original === null) await obs.eval(`app.vault.delete(app.vault.getFileByPath(${json(path)})).then(() => true)`);
			else await restore(path, original);
		}
	});

	await t.step(`${device}: the first keystroke writes the heading with it, and one undo takes both back`, async () => {
		const path = "Daily/12-13.md";
		const before = await read(path);
		try {
			await setClock("2026-12-13T09:00:00");
			await open(path);
			await type("x");
			t.check((await editorText()) === `# Sunday 2026\n\nx\n\n${before}`, `after one key: ${json(await editorText())}`);
			t.check((await placeholder()) === null, "the placeholder stays after the heading is written");
			await obs.eval(`(app.workspace.activeEditor.editor.undo(), true)`);
			await sleep(300);
			t.check((await editorText()) === before, `after one undo: ${json(await editorText())}`);
			await sleep(SAVED);
			t.check((await read(path)) === before, `the file after undo: ${json(await read(path))}`);

			// A mark command is a first input too.
			await obs.eval(`(app.workspace.activeEditor.editor.setCursor({ line: 0, ch: 0 }), app.commands.executeCommandById('forever-notes:mark-task'))`);
			await sleep(300);
			t.check((await editorText()) === `# Sunday 2026\n\n- [ ] \n\n${before}`, `after the task mark: ${json(await editorText())}`);
			await obs.eval(`(app.workspace.activeEditor.editor.undo(), true)`);
			await sleep(300);
			t.check((await editorText()) === before, `after undoing the mark: ${json(await editorText())}`);

			// Typing in an older year's text writes no heading.
			const end = before.indexOf("too much screen time") + "too much screen time".length;
			await obs.eval(`(app.workspace.activeEditor.editor.cm.dispatch({ changes: { from: ${end}, insert: "!" }, userEvent: "input.type" }), true)`);
			await sleep(300);
			t.check((await editorText()) === before.slice(0, end) + "!" + before.slice(end), `typing in 2025: ${json(await editorText())}`);
			await obs.eval(`(app.workspace.activeEditor.editor.undo(), true)`);

			await open(path);
			await type("Coffee");
			await scroll("top");
			await obs.screenshot(`day-heading-typed-${device}`);
		} finally {
			await obs.eval(`(() => { app.workspace.detachLeavesOfType('markdown'); return true; })()`);
			await setClock("2026-12-11T12:00:00");
			await restore(path, before);
		}
	});

	await t.step(`${device}: a heading from outside takes the placeholder away, and two panes write one heading`, async () => {
		const path = "Daily/12-13.md";
		const before = await read(path);
		const headings = (text) => text.split("# Sunday 2026").length - 1;
		try {
			await setClock("2026-12-13T09:00:00");
			await open(path);
			t.check((await placeholder()) !== null, "no placeholder");
			// What a sync from Markup on the Mac does.
			await obs.eval(`app.vault.process(app.vault.getFileByPath(${json(path)}), (c) => '# Sunday 2026\\n\\n- from the Mac\\n\\n' + c).then(() => true)`);
			const gone = await until(`!(${PLACEHOLDER}) && app.workspace.activeEditor.editor.getValue().includes('from the Mac')`);
			t.check(gone, "the placeholder stays after the heading arrived");
			await type("y");
			await sleep(SAVED);
			t.check(headings(await read(path)) === 1, `after the sync and a key: ${json(await read(path))}`);
			await restore(path, before);

			await obs.eval(`(async () => {
				const second = app.workspace.getLeaf('split');
				await second.openFile(app.vault.getFileByPath(${json(path)}));
				await new Promise((r) => setTimeout(r, 1000));
				const first = app.workspace.getLeavesOfType('markdown')[0];
				app.workspace.setActiveLeaf(first, { focus: true });
				first.view.editor.setCursor({ line: 0, ch: 0 });
				first.view.editor.focus();
				return true;
			})()`);
			await type("z");
			await sleep(SAVED);
			const texts = await obs.eval(`app.workspace.getLeavesOfType('markdown').map((leaf) => leaf.view.editor.getValue())`);
			t.check(texts.length === 2 && texts.every((text) => text === `# Sunday 2026\n\nz\n\n${before}`), `two panes: ${json(texts)}`);
			t.check(headings(await read(path)) === 1, `the file: ${json(await read(path))}`);
		} finally {
			await obs.eval(`(() => { app.workspace.detachLeavesOfType('markdown'); return true; })()`);
			await setClock("2026-12-11T12:00:00");
			await restore(path, before);
		}
	});

	await t.step(`${device}: earlier years start folded in live preview and reading view, and a fold arrow opens one`, async () => {
		for (const mode of ["source", "preview"]) {
			await open("Daily/12-11.md", mode);
			await scroll("top");
			t.check(await showing("Shipped the first Forever Notes build"), `${mode}: this year is not open`);
			t.check((await showing("Thursday 2025")) && (await showing("Wednesday 2024")), `${mode}: an earlier year's heading is hidden`);
			t.check(!(await showing("Quiet morning, tea and the newspaper")) && !(await showing("Wedding of a cousin")), `${mode}: an earlier year is open`);
			await obs.screenshot(`day-today-${mode === "source" ? "live" : "reading"}-${device}`);
			if (mode === "preview") {
				await scroll("bottom");
				await obs.screenshot(`day-today-reading-bottom-${device}`);
			}
		}
		await open("✱ December.md");
		await scroll("bottom");
		t.check((await showing("Shipped the Forever Notes build")) && (await showing("2025")) && !(await showing("Walk every morning")), "December: 2025 is not folded");
		await obs.screenshot(`day-month-folded-${device}`);

		await open("Daily/12-11.md");
		await obs.eval(`(() => {
			const line = [...app.workspace.getLeavesOfType('markdown')[0].view.contentEl.querySelectorAll('.cm-line')].find((l) => l.textContent.includes('Thursday 2025'));
			line.querySelector('.cm-fold-indicator .collapse-indicator, .cm-fold-indicator').dispatchEvent(new MouseEvent('click', { bubbles: true }));
			return true;
		})()`);
		await sleep(400);
		t.check(await showing("Quiet morning, tea and the newspaper"), "the fold arrow did not open 2025");
		t.check(!(await showing("Wedding of a cousin")), "opening 2025 opened 2024 too");
		// Switching to another tab and back keeps it open: only opening the note folds.
		await obs.eval(`(async () => {
			const first = app.workspace.getLeavesOfType('markdown')[0];
			const other = app.workspace.getLeaf('tab');
			await other.openFile(app.vault.getFileByPath('✱ Health.md'));
			app.workspace.setActiveLeaf(other, { focus: true });
			await new Promise((r) => setTimeout(r, 400));
			app.workspace.setActiveLeaf(first, { focus: true });
			await new Promise((r) => setTimeout(r, 800));
			other.detach();
			return true;
		})()`);
		t.check(await showing("Quiet morning, tea and the newspaper"), "switching tabs folded 2025 again");
	});
}
