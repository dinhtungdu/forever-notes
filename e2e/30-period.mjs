// The month, quarter and Years panels on Friday 2026-12-11: what the grid, rows and lists show, that Keep writes the
// right line in the right note, and that the Years grid fits a phone. Notes this scenario writes are put back.
// Screenshots (`period-<month|quarter|years|month-reading>-<desktop|mobile>.png`) go to the shots folder.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { repo } from "../scripts/lib/obsidian.mjs";

const J = "app.plugins.getPlugin('forever-notes').journal";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The days of 2026 with real text under their `# <Weekday> 2026` heading, read straight from the fixture files. */
function written2026() {
	const daily = join(repo, "fixtures/vault/Daily");
	return readdirSync(daily)
		.filter((name) => {
			const lines = readFileSync(join(daily, name), "utf8").split("\n");
			const at = lines.findIndex((line) => /^# [A-Za-z]+day 2026$/.test(line));
			if (at < 0) return false;
			const end = lines.findIndex((line, index) => index > at && line.startsWith("# "));
			return lines.slice(at + 1, end < 0 ? undefined : end).some((line) => line.trim() !== "");
		})
		.map((name) => name.slice(0, -".md".length))
		.sort();
}

export default async function (obs, t) {
	const device = obs.mobile ? "mobile" : "desktop";
	const written = written2026();
	const writtenIn = (months) => written.filter((day) => months.includes(Number(day.slice(0, 2))));

	const read = (path) => obs.eval(`app.vault.read(app.vault.getFileByPath(${JSON.stringify(path)}))`);
	const restore = (path, content) => obs.eval(`app.vault.process(app.vault.getFileByPath(${JSON.stringify(path)}), () => ${JSON.stringify(content)})`);

	await obs.eval(`(async () => {
		for (let i = 0; i < 100 && !app.vault.getMarkdownFiles().every((f) => app.metadataCache.getFileCache(f)); i++) await new Promise((r) => setTimeout(r, 100));
		return true;
	})()`);

	const open = async (path, mode = "source") => {
		await obs.eval(`(async () => {
			const leaf = app.workspace.getLeaf(false);
			await leaf.setViewState({ type: 'markdown', state: { file: ${JSON.stringify(path)}, mode: ${JSON.stringify(mode)}, source: false }, active: true });
			app.workspace.setActiveLeaf(leaf, { focus: true });
			return true;
		})()`);
		await ready();
		await obs.eval(`(() => {
			const view = app.workspace.getLeavesOfType('markdown')[0].view;
			(view.getMode() === 'preview' ? view.contentEl.querySelector('.markdown-reading-view .markdown-preview-view') : view.contentEl.querySelector('.cm-scroller')).scrollTop = 0;
			return true;
		})()`);
		await sleep(400);
	};

	/** A snapshot of the panel that is on screen (the other mode keeps a hidden copy), or null while it is not drawn yet. */
	const look = () =>
		obs.eval(`(() => {
			const view = app.workspace.getLeavesOfType('markdown')[0].view;
			const panel = [...view.contentEl.querySelectorAll('.fn-period')].find((e) => e.getBoundingClientRect().width > 0 && e.querySelector('.fn-period-section'));
			if (!panel) return null;
			const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right }; };
			const scroller = view.getMode() === 'preview' ? view.contentEl.querySelector('.markdown-reading-view .markdown-preview-view') : view.contentEl.querySelector('.cm-scroller');
			const text = (e, sel) => e.querySelector(sel)?.textContent.trim() ?? '';
			return {
				file: view.file.path,
				view: box(scroller),
				panel: { ...box(panel), scrollWidth: panel.scrollWidth, clientWidth: panel.clientWidth },
				summary: text(panel, '.fn-period-summary'),
				heads: [...panel.querySelectorAll('.fn-period-head')].map((e) => ({ text: e.textContent, ...box(e) })),
				cells: [...panel.querySelectorAll('.fn-period-cell')].map((e) => ({ date: e.dataset.date, written: e.classList.contains('is-written'), today: e.classList.contains('is-today'), later: e.classList.contains('is-later'), ...box(e) })),
				rows: [...panel.querySelectorAll('.fn-period-row')].map((e) => ({ name: text(e, '.fn-period-name'), count: text(e, '.fn-period-count'), marks: [...e.querySelectorAll('.fn-period-strip > i')].map((i) => ({ date: i.dataset.date, written: i.classList.contains('is-written') })), ...box(e) })),
				year: [...panel.querySelectorAll('.fn-period-year > i[data-date]')].map((e) => ({ date: e.dataset.date, written: e.classList.contains('is-written'), today: e.classList.contains('is-today'), ...box(e) })),
				label: text(panel, '.fn-period-label'),
				lines: [...panel.querySelectorAll('.fn-period-line')].map((e) => ({ text: text(e, '.fn-period-text').replace(text(e, '.fn-period-when'), '').trim(), when: text(e, '.fn-period-when'), keep: box(e.querySelector('.fn-period-keep')) })),
				note: text(panel, '.fn-period-note'),
			};
		})()`);

	/** Waits until the panel is drawn and its list has loaded (the list is read from the vault, so it arrives a moment later). */
	async function ready() {
		for (let i = 0; i < 60; i++) {
			const seen = await look();
			if (seen && (seen.lines.length > 0 || seen.note || i > 20)) return seen;
			await sleep(150);
		}
		throw new Error("the period panel did not appear");
	}

	const click = (selector, text) =>
		obs.eval(`(() => {
			const view = app.workspace.getLeavesOfType('markdown')[0].view;
			const panel = [...view.contentEl.querySelectorAll('.fn-period')].find((e) => e.getBoundingClientRect().width > 0);
			const els = [...panel.querySelectorAll(${JSON.stringify(selector)})];
			const el = ${text === undefined ? "els[0]" : `els.find((e) => e.textContent.includes(${JSON.stringify(text)}))`};
			if (!el) return false;
			el.click();
			return true;
		})()`);
	const keepLine = (text) =>
		obs.eval(`(() => {
			const view = app.workspace.getLeavesOfType('markdown')[0].view;
			const panel = [...view.contentEl.querySelectorAll('.fn-period')].find((e) => e.getBoundingClientRect().width > 0);
			const line = [...panel.querySelectorAll('.fn-period-line')].find((e) => e.querySelector('.fn-period-text').firstChild.textContent.trim() === ${JSON.stringify(text)});
			if (!line) return false;
			line.querySelector('.fn-period-keep').click();
			return true;
		})()`);
	const activeFile = () => obs.eval(`app.workspace.getActiveFile()?.path`);
	async function until(check, message) {
		for (let i = 0; i < 40; i++) {
			const result = await check();
			if (result) return result;
			await sleep(150);
		}
		throw new Error(message);
	}
	const tapSize = (box) => box.h >= 32 && box.w >= 32;

	await t.step(`${device}: December shows its days in a Monday-first grid with a dot on each written day`, async () => {
		await open("✱ December.md");
		const seen = await ready();
		t.check(seen.cells.length === 31, `cells: ${seen.cells.length}`);
		const dots = seen.cells.filter((c) => c.written).map((c) => c.date);
		const expected = writtenIn([12]);
		t.check(JSON.stringify(dots) === JSON.stringify(expected), `dots: ${dots} expected: ${expected}`);
		t.check(!seen.cells.find((c) => c.date === "12-12").written, "12-12 has only an empty heading, so no dot");
		const mondayFirst = seen.heads.map((h) => h.text).join("") === "MTWTFSS";
		t.check(mondayFirst, `weekday heads: ${seen.heads.map((h) => h.text).join("")}`);
		// 2026-12-01 is a Tuesday: its cell sits under the second head, and the first row has one gap before it.
		const first = seen.cells.find((c) => c.date === "12-01");
		const tuesday = seen.heads[1];
		t.check(Math.abs(first.x + first.w / 2 - (tuesday.x + tuesday.w / 2)) < 2, `Dec 1 is at ${first.x}, Tuesday's column at ${tuesday.x}`);
		t.check(first.y > seen.heads[0].y && seen.cells.find((c) => c.date === "12-07").x < first.x, "Dec 7 (Monday) starts the next row, left of Dec 1");
		t.check(JSON.stringify(seen.cells.filter((c) => c.today).map((c) => c.date)) === '["12-11"]', "only Dec 11 is outlined as today");
		const later = seen.cells.filter((c) => c.later).map((c) => c.date);
		t.check(later.length === 20 && later[0] === "12-12" && !seen.cells.find((c) => c.date === "12-11").later, `muted days: ${later}`);
		t.check(seen.summary === `${expected.length} days written in 2026 so far`, `summary: ${seen.summary}`);
		t.check(seen.cells.every(tapSize), "every day is at least 32 px to tap");
		await obs.screenshot(`period-month-${device}`);
	});

	await t.step(`${device}: tapping a day opens its file`, async () => {
		await open("✱ December.md");
		t.check(await click(".fn-period-cell[data-date='12-10']"), "no cell for Dec 10");
		await until(async () => (await activeFile()) === "Daily/12-10.md", `opened ${await activeFile()}`);
	});

	await t.step(`${device}: December lists the lines worth keeping, with their day and reason`, async () => {
		await open("✱ December.md");
		const seen = await ready();
		const visible = (text) => text.replace(/\[\[([^\]|#]+)[^\]]*\]\]/g, "$1");
		const candidates = await obs.eval(`(async () => {
			const list = await ${J}.reviewCandidates({ kind: 'month', month: 12 }, 2026);
			const kept = await ${J}.isKept({ kind: 'month', month: 12 }, 2026, list.map((c) => c.text));
			return [...new Set(list.filter((_, i) => !kept[i]).map((c) => c.text))];
		})()`).then((list) => list.map(visible));
		const shown = seen.lines.map((line) => line.text);
		t.check(JSON.stringify(shown) === JSON.stringify(candidates), `shown ${shown.length}, reviewCandidates ${candidates.length}:\n${shown.join("\n")}\n---\n${candidates.join("\n")}`);
		t.check(seen.label === "From your days", `label: ${seen.label}`);
		// Dec 2 and Dec 6 both hold this done to-do. It is offered once, from Dec 2.
		const twice = seen.lines.filter((line) => line.text === "Renew the bike insurance");
		t.check(twice.length === 1 && twice[0].when === "Dec 2 · done to-do", `a line two days hold: ${JSON.stringify(twice)}`);
		const byText = (text) => seen.lines.find((line) => line.text === text);
		t.check(byText("Shipped the first Forever Notes build to my phone")?.when === "Dec 11 · ✱ line", `✱ line: ${byText("Shipped the first Forever Notes build to my phone")?.when}`);
		t.check(byText("Back up the photos")?.when === "Dec 11 · done to-do", `done: ${byText("Back up the photos")?.when}`);
		t.check(seen.lines.some((line) => line.when === "Dec 11 · links ✱ Health"), "a line linking the Health hub");
		t.check(seen.lines.every((line) => tapSize(line.keep)), "Keep is at least 32 px to tap");
		t.check(seen.lines.every((line) => line.keep.right <= seen.view.right), "Keep fits inside the view");
	});

	await t.step(`${device}: Keep writes the line under Top three: and removes it from the list`, async () => {
		const path = "✱ December.md";
		const before = await read(path);
		try {
			await open(path);
			const text = "Learned how to make bread";
			t.check((await ready()).lines.some((line) => line.text === text), "the line is offered");
			t.check(await keepLine(text), "no Keep button for it");
			await until(async () => !(await look())?.lines.some((line) => line.text === text), "the line is still in the list");
			const after = await read(path);
			t.check(after.startsWith("# 2026\n\nTop three:\n- Shipped the Forever Notes build\n- Learned how to make bread\n"), `December.md starts:\n${after.slice(0, 160)}`);
			const [a, b] = [before.split("\n"), after.split("\n")];
			t.check(b.length === a.length + 1 && JSON.stringify(b.toSpliced(4, 1)) === JSON.stringify(a), "only one line was added");
		} finally {
			await restore(path, before);
		}
	});

	await t.step(`${device}: a line the note already holds is not offered`, async () => {
		await open("✱ December.md");
		const seen = await ready();
		t.check(!seen.lines.some((line) => line.text === "Shipped the Forever Notes build"), "already kept");
		t.check(seen.lines.some((line) => line.text === "Learned how to make bread"), "the line Keep wrote is offered again once the file is put back");
	});

	await t.step(`${device}: Q4 shows a row per month with its days, and a tap opens the month`, async () => {
		await open("✱ Q4.md");
		const seen = await ready();
		t.check(JSON.stringify(seen.rows.map((r) => r.name)) === '["October","November","December"]', `rows: ${seen.rows.map((r) => r.name)}`);
		const months = [[10, 31], [11, 30], [12, 31]];
		months.forEach(([month, length], i) => {
			const row = seen.rows[i];
			const days = writtenIn([month]);
			t.check(row.marks.length === length, `${row.name} strip has ${row.marks.length} marks`);
			t.check(JSON.stringify(row.marks.filter((m) => m.written).map((m) => m.date)) === JSON.stringify(days), `${row.name} dots`);
			t.check(row.count === `${days.length} days`, `${row.name}: ${row.count}`);
			t.check(row.h >= 32, `${row.name} row is ${row.h} px high`);
		});
		await obs.screenshot(`period-quarter-${device}`);
		t.check(await click(".fn-period-row", "October"), "no October row");
		await until(async () => (await activeFile()) === "✱ October.md", `opened ${await activeFile()}`);
	});

	await t.step(`${device}: Q4 lists what the months kept, and Keep writes under #### Review`, async () => {
		const path = "✱ Q4.md";
		const before = await read(path);
		try {
			await open(path);
			const seen = await ready();
			t.check(seen.label === "Kept by your months", `label: ${seen.label}`);
			const shown = seen.lines.map((line) => line.text);
			const kept = ["Moved into the new flat", "Cabin weekend in the fog", "Learned how to make bread", "Savings review done", "Hosted the neighbors", "Ten weeks of stretching", "Shipped the Forever Notes build"];
			t.check(JSON.stringify(shown) === JSON.stringify(kept), `shown:\n${shown.join("\n")}`);
			t.check(seen.lines[3].when === "Kept in ✱ November", `source: ${seen.lines[3].when}`);
			t.check(await keepLine("Savings review done"), "no Keep button");
			await until(async () => !(await look())?.lines.some((line) => line.text === "Savings review done"), "the line is still in the list");
			const after = await read(path);
			const at = (text) => text.slice(0, text.indexOf("# 2025"));
			t.check(at(after).includes("#### Review\n- Savings review done"), `Q4.md 2026 section:\n${at(after)}`);
			t.check(after.slice(after.indexOf("# 2025")) === before.slice(before.indexOf("# 2025")), "the 2025 section did not change");
		} finally {
			await restore(path, before);
		}
	});

	await t.step(`${device}: Years has a row per quarter and a cell for every day of 2026, inside the view`, async () => {
		await open("✱ Years.md");
		const seen = await ready();
		t.check(JSON.stringify(seen.rows.map((r) => r.name)) === '["Q1","Q2","Q3","Q4"]', `rows: ${seen.rows.map((r) => r.name)}`);
		[[1, 2, 3], [4, 5, 6], [7, 8, 9], [10, 11, 12]].forEach((months, i) => {
			t.check(seen.rows[i].count === `${writtenIn(months).length} days written`, `${seen.rows[i].name}: ${seen.rows[i].count}`);
		});
		t.check(seen.year.length === 365, `cells: ${seen.year.length}`);
		t.check(new Set(seen.year.map((c) => c.date)).size === 365 && !seen.year.some((c) => c.date === "02-29"), "one cell per day, no Feb 29 in 2026");
		t.check(JSON.stringify(seen.year.filter((c) => c.written).map((c) => c.date)) === JSON.stringify(written), "written cells match the day files");
		t.check(JSON.stringify(seen.year.filter((c) => c.today).map((c) => c.date)) === '["12-11"]', "today is marked");
		// 7 rows, one column per week.
		const rows = new Set(seen.year.map((c) => Math.round(c.y)));
		t.check(rows.size === 7, `rows: ${rows.size}`);
		t.check(new Set(seen.year.map((c) => Math.round(c.x))).size >= 52, "one column per week");
		const left = Math.min(...seen.year.map((c) => c.x));
		const right = Math.max(...seen.year.map((c) => c.right));
		t.check(left >= seen.view.x && right <= seen.view.right, `grid ${Math.round(left)}..${Math.round(right)} inside the view ${Math.round(seen.view.x)}..${Math.round(seen.view.right)}`);
		t.check(seen.panel.scrollWidth <= seen.panel.clientWidth + 1, `the panel scrolls sideways: ${seen.panel.scrollWidth} > ${seen.panel.clientWidth}`);
		t.check(seen.year.every((c) => c.w >= 4), `a cell is ${Math.min(...seen.year.map((c) => c.w))} px wide`);
		await obs.screenshot(`period-years-${device}`);
		t.check(await click(".fn-period-row", "Q2"), "no Q2 row");
		await until(async () => (await activeFile()) === "✱ Q2.md", `opened ${await activeFile()}`);
	});

	await t.step(`${device}: Years lists what the quarters kept, and Keep writes it into 2026`, async () => {
		const path = "✱ Years.md";
		const before = await read(path);
		try {
			await open(path);
			const seen = await ready();
			t.check(seen.label === "Kept by your quarters", `label: ${seen.label}`);
			t.check(seen.lines.some((line) => line.text === "Ran a 5k without stopping" && line.when === "Kept in ✱ Q1"), `lines: ${seen.lines.map((l) => l.text)}`);
			t.check(await keepLine("Ran a 5k without stopping"), "no Keep button");
			await until(async () => !(await look())?.lines.some((line) => line.text === "Ran a 5k without stopping"), "the line is still in the list");
			const after = await read(path);
			const section = after.slice(0, after.indexOf("# 2025"));
			t.check(section.includes("- Ran a 5k without stopping"), `Years.md 2026 section:\n${section}`);
			t.check(after.slice(after.indexOf("# 2025")) === before.slice(before.indexOf("# 2025")), "the 2025 section did not change");
		} finally {
			await restore(path, before);
		}
	});

	await t.step(`${device}: the month panel is drawn in reading view too`, async () => {
		await open("✱ December.md", "preview");
		const seen = await ready();
		t.check(seen.cells.length === 31 && seen.lines.length > 0, `cells ${seen.cells.length}, lines ${seen.lines.length}`);
		await obs.screenshot(`period-month-reading-${device}`);
	});
}
