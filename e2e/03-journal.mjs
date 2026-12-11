// The journal adapter, `plugin.journal`, against the fixture vault on Friday 2026-12-11: days written, open tasks,
// ticking a task, today's heading, review and Keep. Every note this scenario writes is put back at the end of its step.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { repo } from "../scripts/lib/obsidian.mjs";

const J = "app.plugins.getPlugin('forever-notes').journal";
const sleep = "(ms) => new Promise((r) => setTimeout(r, ms))";

/** The day files with real text under a `# <Weekday> 2026` heading, read straight from the fixture, without the plugin's rules. */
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
		.map((name) => `Daily/${name}`)
		.sort();
}

export default async function (obs, t) {
	const device = obs.mobile ? "mobile" : "desktop";
	const read = (path) => obs.eval(`app.vault.read(app.vault.getFileByPath(${JSON.stringify(path)}))`);
	const restore = (path, content) => obs.eval(`app.vault.process(app.vault.getFileByPath(${JSON.stringify(path)}), () => ${JSON.stringify(content)})`);

	await obs.eval(`(async () => {
		const sleep = ${sleep};
		for (let i = 0; i < 100 && !app.vault.getMarkdownFiles().every((f) => app.metadataCache.getFileCache(f)); i++) await sleep(100);
		return true;
	})()`);

	await t.step(`${device}: days written in 2026 match the fixture`, async () => {
		const expected = written2026();
		const seen = await obs.eval(`[...${J}.daysWritten(2026)].sort()`);
		t.check(JSON.stringify(seen) === JSON.stringify(expected), `got ${seen.length}, expected ${expected.length}: ${seen.filter((p) => !expected.includes(p)).join(", ")} | ${expected.filter((p) => !seen.includes(p)).join(", ")}`);
		t.check(!seen.includes("Daily/12-12.md"), "12-12 has only an empty heading");
		for (const missing of ["01-13", "03-27", "06-08", "09-21", "10-30", "11-03"]) t.check(!seen.includes(`Daily/${missing}.md`), `${missing} has no file`);
		t.check(seen.includes("Daily/12-11.md") && !seen.some((p) => p > "Daily/12-11.md" && p !== "Daily/12-12.md" && p.startsWith("Daily/12-")), "nothing after today but 12-12");
		const december = await obs.eval(`${J}.daysWritten(2026, { kind: 'month', month: 12 }).size`);
		t.check(december === expected.filter((p) => p.startsWith("Daily/12-")).length, `December: ${december}`);
		const leap = await obs.eval(`[${J}.daysWritten(2024, { kind: 'month', month: 2 }).has('Daily/02-29.md'), ${J}.daysWritten(2025, { kind: 'years' }).has('Daily/02-29.md')]`);
		t.check(leap[0] === true && leap[1] === false, `Feb 29 counts in 2024 only: ${leap}`);
	});

	await t.step(`${device}: the open tasks of the last 30 days come from exactly five days`, async () => {
		const tasks = await obs.eval(`${J}.openTasks().then((tasks) => tasks.map((t) => ({ path: t.path, year: t.year, lines: t.lines })))`);
		const days = [...new Set(tasks.map((task) => task.path))];
		t.check(JSON.stringify(days) === JSON.stringify(["11-14", "11-22", "12-02", "12-08", "12-10"].map((d) => `Daily/${d}.md`)), `days: ${days.join(", ")}`);
		t.check(tasks.every((task) => task.year === 2026 && task.lines[0].startsWith("- [ ] ")), JSON.stringify(tasks));
		t.check(tasks.some((task) => task.path === "Daily/12-10.md" && task.lines[0] === "- [ ] Send the tax form"), "12-10's tax form");
	});

	await t.step(`${device}: ticking a task changes only its line, and tells listeners`, async () => {
		const [task] = await obs.eval(`${J}.openTasks()`);
		const before = await read(task.path);
		await obs.eval(`(() => { window.__fnChanges = 0; window.__fnStop = ${J}.onChange(() => window.__fnChanges++); return true; })()`);
		try {
			const ticked = await obs.eval(`${J}.openTasks().then((tasks) => ${J}.checkTask(tasks[0]))`);
			t.check(ticked === true, "checkTask said no");
			const after = await read(task.path);
			const [a, b] = [before.split("\n"), after.split("\n")];
			const changed = a.flatMap((line, index) => (line === b[index] ? [] : [index]));
			t.check(a.length === b.length && changed.length === 1, `changed lines: ${changed}`);
			t.check(b[changed[0]] === a[changed[0]].replace("- [ ] ", "- [x] ") && a[changed[0]] === task.lines[0], `${a[changed[0]]} -> ${b[changed[0]]}`);
			t.check((await obs.eval(`${J}.checkTask(${JSON.stringify(task)})`)) === false, "a task already ticked is left alone");
			const changes = await obs.eval(`(async () => { const sleep = ${sleep}; for (let i = 0; i < 30 && !window.__fnChanges; i++) await sleep(100); return window.__fnChanges; })()`);
			t.check(changes > 0, "onChange did not fire");
		} finally {
			await obs.eval(`(() => { window.__fnStop(); return true; })()`);
			await restore(task.path, before);
		}
	});

	await t.step(`${device}: today's heading goes above older years, in the open editor too`, async () => {
		const path = "Daily/12-13.md";
		const before = await read(path);
		try {
			// The clock stays on Dec 11, so the day feature leaves Dec 13 alone when it opens, and the heading is added here.
			await obs.eval(`(async () => {
				await app.workspace.getLeaf(false).openFile(app.vault.getFileByPath(${JSON.stringify(path)}));
				return true;
			})()`);
			const sunday = "new Date('2026-12-13T09:00:00')";
			const result = await obs.eval(`${J}.addDayHeading(app.vault.getFileByPath(${JSON.stringify(path)}), ${sunday})`);
			const after = await read(path);
			t.check(result.added === true && result.heading === 0, JSON.stringify(result));
			t.check(after === `# Sunday 2026\n\n\n\n${before}`, JSON.stringify(after));
			const editor = await obs.eval(`(async () => { await (${sleep})(300); return app.workspace.activeEditor.editor.getValue(); })()`);
			t.check(editor === after, `the editor shows: ${JSON.stringify(editor)}`);
			const again = await obs.eval(`${J}.addDayHeading(app.vault.getFileByPath(${JSON.stringify(path)}), ${sunday})`);
			t.check(again.added === false && again.heading === 0 && (await read(path)) === after, "a second call changes nothing");
			const counted = await obs.eval(`(async () => { await (${sleep})(500); return ${J}.daysWritten(2026).has(${JSON.stringify(path)}); })()`);
			t.check(counted === false, "an empty heading is not a day written");
		} finally {
			await obs.eval(`(() => { app.workspace.detachLeavesOfType('markdown'); return true; })()`);
			await restore(path, before);
		}
	});

	await t.step(`${device}: December's review offers ✱, done and hub lines, and Keep writes under Top three:`, async () => {
		const candidates = await obs.eval(`${J}.reviewCandidates({ kind: 'month', month: 12 }, 2026)`);
		const find = (text) => candidates.find((c) => c.text === text && c.source.month === 12 && c.source.day === 11);
		t.check(find("Shipped the first Forever Notes build to my phone")?.reason.kind === "important", "✱ line");
		t.check(find("Back up the photos")?.reason.kind === "done", "done to-do");
		const linked = find("Long run along the river [[✱ Health]]")?.reason;
		t.check(linked?.kind === "linked" && linked.title === "✱ Health", `hub line: ${JSON.stringify(linked)}`);
		t.check(!candidates.some((c) => c.text === "Dinner with the neighbors"), "an event is not offered");
		const quarter = await obs.eval(`${J}.reviewCandidates({ kind: 'quarter', quarter: 4 }, 2026)`);
		t.check(quarter.some((c) => c.text === "Shipped the Forever Notes build" && c.source.month === 12 && c.reason.kind === "kept"), "Q4 offers December's kept line");

		const path = "✱ December.md";
		const before = await read(path);
		const month = "{ kind: 'month', month: 12 }";
		try {
			t.check((await obs.eval(`${J}.isKept(${month}, 2026, ['Back up the photos'])`))[0] === false, "not kept yet");
			t.check((await obs.eval(`${J}.keep(${month}, 2026, 'Back up the photos')`)) === true, "keep said no");
			const after = await read(path);
			t.check(after === before.replace("- Shipped the Forever Notes build\n", "- Shipped the Forever Notes build\n- Back up the photos\n"), JSON.stringify(after));
			t.check((await obs.eval(`${J}.isKept(${month}, 2026, ['Back up the photos'])`))[0] === true, "kept now");
			t.check((await obs.eval(`${J}.keep(${month}, 2026, 'Back up the photos')`)) === false && (await read(path)) === after, "keeping twice writes nothing");
		} finally {
			await restore(path, before);
		}
	});

	await t.step(`${device}: opening a missing place creates its empty note`, async () => {
		const opened = await obs.eval(`${J}.openPlace({ kind: 'day', month: 1, day: 13 }).then((file) => ({ path: file.path, active: app.workspace.getActiveFile()?.path }))`);
		try {
			t.check(opened.path === "Daily/01-13.md" && opened.active === "Daily/01-13.md", JSON.stringify(opened));
			t.check((await read("Daily/01-13.md")) === "", "the new note is empty");
			t.check((await obs.eval(`${J}.placeOf('Daily/01-13.md')?.kind`)) === "day" && (await obs.eval(`${J}.homePath`)) === "✱ Home.md", "placeOf and homePath");
		} finally {
			await obs.eval(`(async () => { app.workspace.detachLeavesOfType('markdown'); await app.vault.delete(app.vault.getFileByPath('Daily/01-13.md')); return true; })()`);
		}
	});
}
