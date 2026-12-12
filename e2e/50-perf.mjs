// Speed on a big vault, with the CPU slowed 4x through Chrome's DevTools, which stands in for a mid-range Android phone.
// It turns the vault copy into one like Tung's: 366 day files with five years each, and about 420 other notes, about 800
// in all. It times opening notes, typing, a save, the next button and the calendar, first with the plugin off for
// Obsidian's own share, then on. It prints each number and fails when one is far past what it measured when it was
// written (see LIMIT), so it catches a real slowdown without flaking. Every note it writes or adds is put back at the end.
import { FIXED_NOW } from "../scripts/lib/obsidian.mjs";

const RATE = 4;
/**
 * Limits at 4x, about twice what the scenario measured when it was written (desktop and mobile mode were alike), or the
 * goal itself where the measured value was near zero. The comment after each gives the measured median.
 */
const LIMIT = {
	onload: 10, // 5 ms with no note open, as at startup
	onloadWithNote: 20, // 9 ms
	today: 150, // 61 ms, of which Obsidian's own open is 62 ms
	month: 100, // 44 ms
	years: 120, // 58 ms
	plain: 80, // 36 ms, of which Obsidian's own open is 35 ms
	nextDay: 200, // 93 ms, of which Obsidian's own move to the next day is 81 ms
	calendar: 80, // 31 ms
	keystroke: 8, // what the plugin adds to one keystroke: under 1 ms
	longTask: 100, // no long task while typing
};
const RUNS = 5;
const ID = "forever-notes";
const TODAY = "Daily/12-11.md";
/** A plain note of the big vault: not part of the journal, so it gets only the bar. */
const PLAIN = "Notes/Note 7.md";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ms = (n) => `${Math.round(n)} ms`;
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const range = (list) => `${ms(Math.min(...list))} to ${ms(Math.max(...list))}`;
const max = (list) => Math.max(0, ...list);

/** Runs in the page: rewrites the vault copy into a big one, and keeps what it changed so `restore` can put it back. */
export const BUILD = `(async () => {
	let seed = 11;
	const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
	const pick = (list) => list[Math.floor(rnd() * list.length)];
	const NOTES = 420;
	const note = () => "[[Note " + (1 + Math.floor(rnd() * NOTES)) + "]]";
	const words = ["walked", "to", "the", "market", "and", "bought", "bread", "called", "Mom", "about", "the", "holidays", "read", "two", "chapters", "fixed", "the", "bike", "planned", "the", "week", "long", "run", "by", "the", "river", "cooked", "soup", "for", "everyone", "quiet", "morning", "with", "tea"];
	const sentence = () => { const n = 6 + Math.floor(rnd() * 10); const out = []; for (let i = 0; i < n; i++) out.push(pick(words)); const s = out.join(" "); return s[0].toUpperCase() + s.slice(1); };
	const line = (open) => {
		const r = rnd();
		if (open || r < 0.015) return "- [ ] " + sentence(); // about as many open tasks as the fixture: a few days a month
		if (r < 0.2) return "- [x] " + sentence();
		if (r < 0.3) return "- ○ " + sentence();
		if (r < 0.37) return "- ✱ " + sentence();
		if (r < 0.55) return "- " + sentence() + " " + note();
		return "- " + sentence();
	};
	const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
	const pad = (n) => String(n).padStart(2, "0");
	const files = new Map(), expect = new Map();
	for (let month = 1; month <= 12; month++) {
		for (let day = 1; day <= new Date(2024, month, 0).getDate(); day++) {
			const sections = [];
			for (const year of [2026, 2025, 2024, 2023, 2022]) {
				const date = new Date(year, month - 1, day);
				if (date.getMonth() !== month - 1) continue; // Feb 29 outside a leap year
				const heading = "# " + WEEKDAYS[date.getDay()] + " " + year;
				if (year === 2026 && (month === 12 && day === 12)) { sections.push(heading + "\\n"); continue; } // tomorrow, opened but not written
				if (year === 2026 && month === 12 && day > 11) continue;
				const lines = [];
				const count = 4 + Math.floor(rnd() * 9);
				for (let i = 0; i < count; i++) lines.push(line(year === 2026 && month === 12 && day === 10 && i === 0));
				if (rnd() < 0.1) lines.push("", "## Evening", "", line(false), line(false));
				sections.push(heading + "\\n\\n" + lines.join("\\n") + "\\n");
			}
			const path = "Daily/" + pad(month) + "-" + pad(day) + ".md";
			files.set(path, sections.join("\\n"));
			expect.set(path, sections.length);
		}
	}
	for (let n = 1; n <= NOTES; n++) {
		const tags = n % 9 === 0 ? "\\n\\n#project" : "";
		files.set("Notes/Note " + n + ".md", "# Note " + n + "\\n\\n" + sentence() + ". " + sentence() + ". See " + note() + ".\\n\\n- " + sentence() + "\\n- " + sentence() + " " + note() + "\\n\\n" + sentence() + "." + tags + "\\n");
	}
	window.__fnPerfUndo = { original: {}, created: [] };
	if (!app.vault.getFolderByPath("Notes")) { await app.vault.createFolder("Notes"); window.__fnPerfUndo.created.push("Notes"); }
	const entries = [...files];
	for (let i = 0; i < entries.length; i += 50) {
		await Promise.all(entries.slice(i, i + 50).map(async ([path, content]) => {
			const file = app.vault.getFileByPath(path);
			if (file) { window.__fnPerfUndo.original[path] = await app.vault.read(file); await app.vault.modify(file, content); }
			else { await app.vault.create(path, content); window.__fnPerfUndo.created.push(path); }
		}));
	}
	// Wait until the metadata cache has every day file's new headings.
	const ready = () => [...expect].every(([path, n]) => {
		const file = app.vault.getFileByPath(path), cache = file && app.metadataCache.getFileCache(file);
		return cache && (cache.headings ?? []).filter((h) => h.level === 1).length === n;
	});
	for (let i = 0; i < 600 && !ready(); i++) await new Promise((r) => setTimeout(r, 100));
	return { notes: app.vault.getMarkdownFiles().length, days: app.vault.getMarkdownFiles().filter((f) => f.path.startsWith("Daily/")).length, ready: ready(), bytes: [...files.values()].filter((_, i) => i < 366).reduce((s, c) => s + c.length, 0) };
})()`;

export const RESTORE = `(async () => {
	app.workspace.detachLeavesOfType("markdown");
	const undo = window.__fnPerfUndo;
	if (!undo) return true;
	for (const [path, content] of Object.entries(undo.original)) await app.vault.modify(app.vault.getFileByPath(path), content);
	for (const path of [...undo.created].reverse()) { const f = app.vault.getAbstractFileByPath(path); if (f) await app.vault.delete(f, true); }
	delete window.__fnPerfUndo;
	return true;
})()`;

/** Runs in the page: helpers that open a note and wait until it is drawn, and record long tasks. */
export const SETUP = `(() => {
	if (!window.__perf) {
		window.__perf = { long: [] };
		new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__perf.long.push({ start: e.startTime, duration: e.duration }); }).observe({ type: "longtask", buffered: true });
	}
	const P = window.__perf;
	P.frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
	P.view = () => app.workspace.getLeavesOfType("markdown")[0]?.view;
	/** Resolves once check() is true, checking after every DOM change. */
	P.until = (check, timeout = 10000) => new Promise((resolve, reject) => {
		if (check()) return resolve();
		const watcher = new MutationObserver(() => { if (check()) { watcher.disconnect(); clearTimeout(timer); resolve(); } });
		const timer = setTimeout(() => { watcher.disconnect(); reject(new Error("timed out waiting for the note to be drawn")); }, timeout);
		watcher.observe(document.body, { childList: true, subtree: true, attributes: true });
	});
	const has = (sel, n = 1) => (P.view()?.containerEl.querySelectorAll(sel).length ?? 0) >= n;
	const at = (path) => P.view()?.file?.path === path;
	/** What "drawn" means for each kind of note, with the plugin on and with it off (then only the text). */
	P.drawn = {
		text: (path) => () => at(path) && has(".cm-content .cm-line", 3),
		// The editor draws the area below the text only once it is near the screen, and Tomorrow inside it a moment later.
		today: () => at(${JSON.stringify(TODAY)}) && has(".fn-trail") && has(".fn-day-week .fn-day-weekday", 7) && has(".fn-day-open .fn-day-task") && (has(".fn-day-tomorrow") || !has(".fn-area-below")) && has(".cm-content .cm-line", 3),
		day: (path) => () => at(path) && has(".fn-trail") && P.view().containerEl.querySelector(".fn-day-weekday.is-shown .fn-day-weekday-number")?.textContent === String(Number(path.slice(-5, -3))) && has(".cm-content .cm-line", 3),
		month: () => at("✱ December.md") && has(".fn-period .fn-cal-cell", 31) && has(".cm-content .cm-line", 3),
		years: () => at("✱ Years.md") && has(".fn-period-year > i[data-date]", 365) && has(".cm-content .cm-line", 3),
		plain: () => at(${JSON.stringify(PLAIN)}) && has(".fn-bar .fn-trail-item") && has(".cm-content .cm-line", 3),
	};
	/** Closes every note, then opens \`path\` and times it until \`check\` holds and the next frame is drawn. */
	P.open = async (path, check) => {
		app.workspace.detachLeavesOfType("markdown");
		await new Promise((r) => setTimeout(r, 300));
		const long0 = P.long.length, t0 = performance.now();
		await app.workspace.getLeaf(false).openFile(app.vault.getFileByPath(path), { active: true });
		await P.until(check);
		const drawn = performance.now();
		await P.frame();
		return { drawn: drawn - t0, painted: performance.now() - t0, long: P.long.slice(long0).map((e) => e.duration) };
	};
	return true;
})()`;

export default async function (obs, t) {
	const device = obs.mobile ? "mobile" : "desktop";
	const setClock = () => obs.eval(`(() => { app.plugins.getPlugin(${JSON.stringify(ID)}).test.clock.set(${JSON.stringify(FIXED_NOW)}); return true; })()`);
	/** Runs `fn` with the CPU slowed, and always speeds it up again. */
	const slow = async (fn) => {
		await obs.throttle(RATE);
		try {
			return await fn();
		} finally {
			await obs.throttle(1);
		}
	};
	const openRuns = async (path, check) => {
		const runs = [];
		for (let i = 0; i < RUNS; i++) runs.push(await slow(() => obs.eval(`window.__perf.open(${JSON.stringify(path)}, ${check})`)));
		return runs;
	};
	const report = (name, runs) => {
		const drawn = runs.map((r) => r.painted);
		const long = runs.flatMap((r) => r.long);
		t.log(`${name}: median ${ms(median(drawn))} (${range(drawn)}, ${runs.length} runs) to drawn and painted; long tasks ${long.length}, longest ${ms(max(long))}`);
		return median(drawn);
	};
	/** What one keystroke in the open note costs the editor: 100 input transactions, timed in the page, per keystroke. */
	const keystrokeCost = () =>
		slow(() =>
			obs.eval(`(() => {
				const view = window.__perf.view(), cm = view.editor.cm;
				const pos = cm.state.doc.line(3).to;
				const t0 = performance.now();
				for (let i = 0; i < 100; i++) cm.dispatch({ changes: { from: pos + i, insert: "a" }, selection: { anchor: pos + i + 1 }, userEvent: "input.type" });
				const took = (performance.now() - t0) / 100;
				cm.dispatch({ changes: { from: pos, to: pos + 100 }, userEvent: "delete" });
				return took;
			})()`),
		);

	/** Types 200 characters at the start of today's 2026 entry, one key every 60 ms, then waits for the save. */
	const type200 = async () => {
		await obs.eval(`(() => {
			const P = window.__perf, editor = P.view().editor;
			editor.setCursor({ line: 2, ch: editor.getLine(2).length });
			editor.focus();
			P.keys = [];
			P.eventObserver?.disconnect();
			P.eventObserver = new PerformanceObserver((list) => { for (const e of list.getEntries()) P.keys.push({ name: e.name, duration: e.duration }); });
			P.eventObserver.observe({ type: "event", durationThreshold: 16 });
			return true;
		})()`);
		const text = " and then a long walk along the river with the dog before the rain came in, which was nice for a change of pace".repeat(2).slice(0, 200);
		const { from, before } = await slow(async () => {
			const before = await obs.eval(`window.__perf.view().editor.getValue().length`);
			const from = await obs.eval(`performance.now()`);
			for (const ch of text) {
				await obs.cdp("Input.dispatchKeyEvent", { type: "keyDown", text: ch, key: ch, unmodifiedText: ch });
				await obs.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: ch });
				await sleep(60);
			}
			await sleep(3000); // Obsidian saves two seconds after the last keystroke
			return { from, before };
		});
		const typed = (await obs.eval(`window.__perf.view().editor.getValue().length`)) - before;
		const long = (await obs.eval(`window.__perf.long.filter((e) => e.start >= ${from}).map((e) => e.duration)`)) ?? [];
		const keys = await obs.eval(`window.__perf.keys`);
		const slowKeys = keys.filter((e) => e.name === "keydown" || e.name === "input" || e.name === "beforeinput");
		return { typed, long, slow: slowKeys.length, slowest: max(slowKeys.map((e) => e.duration)) };
	};

	/** Moves from today to each of the next five days in the same tab with `go(path)`, and times each until `drawn(path)` holds. */
	const nextDays = async (go, drawn) => {
		const runs = [];
		for (let day = 12; day < 12 + RUNS; day++) {
			const path = `Daily/12-${day}.md`;
			runs.push(
				await slow(() =>
					obs.eval(`(async () => {
						const P = window.__perf, long0 = P.long.length, bar = P.view().containerEl.querySelector(".fn-bar");
						const t0 = performance.now();
						await (${go})(${JSON.stringify(path)});
						await P.until(() => ${drawn}(${JSON.stringify(path)})() && (!bar || P.view().containerEl.querySelector(".fn-bar") !== bar));
						const drawn = performance.now();
						await P.frame();
						return { drawn: drawn - t0, painted: performance.now() - t0, long: P.long.slice(long0).map((e) => e.duration) };
					})()`),
				),
			);
			await sleep(300);
		}
		return runs;
	};

	try {
		await t.step(`${device}: build a vault of about 800 notes, day files with five years each`, async () => {
			const built = await obs.eval(BUILD);
			t.log(`${built.notes} notes, ${built.days} day files, ${Math.round(built.bytes / 1024)} KB of day text`);
			t.check(built.ready, "the metadata cache did not take the new day files");
			t.check(built.notes >= 780 && built.days === 366, JSON.stringify(built));
			await obs.eval(SETUP);
			await obs.cdp("Performance.enable");
		});

		const baseline = {};
		await t.step(`${device}: with the plugin off, what Obsidian itself takes at ${RATE}x`, async () => {
			await obs.eval(`app.plugins.disablePlugin(${JSON.stringify(ID)}).then(() => true)`);
			try {
				baseline.today = report("open today's note, plugin off", await openRuns(TODAY, `window.__perf.drawn.text(${JSON.stringify(TODAY)})`));
				baseline.month = report("open ✱ December, plugin off", await openRuns("✱ December.md", `window.__perf.drawn.text("✱ December.md")`));
				baseline.years = report("open ✱ Years, plugin off", await openRuns("✱ Years.md", `window.__perf.drawn.text("✱ Years.md")`));
				baseline.plain = report("open a plain note, plugin off", await openRuns(PLAIN, `window.__perf.drawn.text(${JSON.stringify(PLAIN)})`));
				const plainCosts = [];
				for (let i = 0; i < 3; i++) plainCosts.push(await keystrokeCost());
				baseline.plainKey = median(plainCosts);
				t.log(`one keystroke in a plain note, plugin off: ${baseline.plainKey.toFixed(2)} ms (median of 3 x 100)`);
				await obs.eval(`window.__perf.open(${JSON.stringify(TODAY)}, window.__perf.drawn.text(${JSON.stringify(TODAY)}))`);
				baseline.day = report("next day in the same tab, plugin off", await nextDays(`(path) => app.workspace.getLeaf(false).openFile(app.vault.getFileByPath(path))`, "window.__perf.drawn.text"));
				await obs.eval(`window.__perf.open(${JSON.stringify(TODAY)}, window.__perf.drawn.text(${JSON.stringify(TODAY)}))`);
				const costs = [];
				for (let i = 0; i < 3; i++) costs.push(await keystrokeCost());
				baseline.key = median(costs);
				t.log(`one keystroke in today's note, plugin off: ${baseline.key.toFixed(2)} ms (median of 3 x 100)`);
				const typing = await type200();
				t.log(`typing 200 characters, plugin off: long tasks ${typing.long.length}, longest ${ms(max(typing.long))}; key to paint: ${typing.slow} key events took 16 ms or more, longest ${ms(typing.slowest)}`);
			} finally {
				await obs.eval(`app.plugins.enablePlugin(${JSON.stringify(ID)}).then(() => true)`);
				await setClock();
			}
		});

		/** Turns the plugin off and on again with Obsidian's own calls, and times its `onload` from outside. */
		const enable = (withNote) =>
			slow(() =>
				obs.eval(`(async () => {
					const P = window.__perf, old = app.plugins.getPlugin(${JSON.stringify(ID)});
					const proto = Object.getPrototypeOf(Object.getPrototypeOf(old));
					const own = Object.getOwnPropertyDescriptor(proto, "load"), original = proto.load, m = {};
					proto.load = function (...args) {
						if (this.manifest?.id !== ${JSON.stringify(ID)}) return original.apply(this, args);
						this.clock.set(${JSON.stringify(FIXED_NOW)});
						const onload = this.onload;
						this.onload = async (...a) => { m.onloadStart = performance.now(); const p = onload.apply(this, a); m.onloadSync = performance.now(); try { return await p; } finally { m.onloadEnd = performance.now(); } };
						return original.apply(this, args);
					};
					try {
						await app.plugins.disablePlugin(${JSON.stringify(ID)});
						await new Promise((r) => setTimeout(r, 300));
						const long0 = P.long.length;
						m.start = performance.now();
						await app.plugins.enablePlugin(${JSON.stringify(ID)});
						m.enabled = performance.now();
						if (${withNote}) await P.until(P.drawn.today);
						m.drawn = performance.now();
						await P.frame();
						m.painted = performance.now();
						m.long = P.long.slice(long0).map((e) => e.duration);
					} finally {
						if (own) Object.defineProperty(proto, "load", own); else delete proto.load;
					}
					return { onload: m.onloadSync - m.onloadStart, onloadAsync: m.onloadEnd - m.onloadStart, enable: m.enabled - m.start, painted: m.painted - m.start, long: m.long };
				})()`),
			);

		await t.step(`${device}: plugin onload at ${RATE}x, with no note open as at startup, and with today's note open`, async () => {
			const took = {};
			for (const withNote of [false, true]) {
				const runs = [];
				for (let i = 0; i < RUNS; i++) {
					if (withNote) await obs.eval(`window.__perf.open(${JSON.stringify(TODAY)}, window.__perf.drawn.today)`);
					else await obs.eval(`(() => { app.workspace.detachLeavesOfType("markdown"); return true; })()`);
					runs.push(await enable(withNote));
					await setClock();
				}
				const onload = runs.map((r) => r.onload);
				const long = runs.flatMap((r) => r.long);
				t.log(`${withNote ? "today's note open" : "no note open"}: onload ${ms(median(onload))} median (${range(onload)}), ${ms(median(runs.map((r) => r.onloadAsync)))} until its promise settles; enablePlugin ${ms(median(runs.map((r) => r.enable)))}${withNote ? `; today's panels painted ${ms(median(runs.map((r) => r.painted)))} after enabling` : ""}; long tasks ${long.length}, longest ${ms(max(long))}`);
				took[withNote] = median(onload);
			}
			t.check(took[false] < LIMIT.onload, `onload took ${ms(took[false])} with no note open`);
			t.check(took[true] < LIMIT.onloadWithNote, `onload took ${ms(took[true])} with today's note open`);
		});

		await t.step(`${device}: open today's note at ${RATE}x`, async () => {
			const m = report("open today's note", await openRuns(TODAY, "window.__perf.drawn.today"));
			const shown = await obs.eval(`(() => { const r = window.__perf.view().containerEl; return { tasks: r.querySelectorAll(".fn-day-open .fn-day-task").length, tomorrow: !!r.querySelector(".fn-day-tomorrow") }; })()`);
			t.log(`  ${shown.tasks} open tasks; Tomorrow ${shown.tomorrow ? "is drawn" : "is off screen"}`);
			t.log(`  the plugin adds ${ms(m - baseline.today)} to Obsidian's own ${ms(baseline.today)}`);
			t.check(m < LIMIT.today, `today's note took ${ms(m)}`);
		});

		await t.step(`${device}: open ✱ December and ✱ Years at ${RATE}x`, async () => {
			const month = report("open ✱ December", await openRuns("✱ December.md", "window.__perf.drawn.month"));
			t.log(`  the plugin adds ${ms(month - baseline.month)} to Obsidian's own ${ms(baseline.month)}`);
			t.check(month < LIMIT.month, `✱ December took ${ms(month)}`);
			const years = report("open ✱ Years", await openRuns("✱ Years.md", "window.__perf.drawn.years"));
			t.log(`  the plugin adds ${ms(years - baseline.years)} to Obsidian's own ${ms(baseline.years)}`);
			t.check(years < LIMIT.years, `✱ Years took ${ms(years)}`);
		});

		await t.step(`${device}: open a plain note, and type in it, at ${RATE}x`, async () => {
			const m = report("open a plain note", await openRuns(PLAIN, "window.__perf.drawn.plain"));
			t.log(`  the plugin adds ${ms(m - baseline.plain)} to Obsidian's own ${ms(baseline.plain)}`);
			t.check(m < LIMIT.plain, `a plain note took ${ms(m)}`);
			const costs = [];
			for (let i = 0; i < 3; i++) costs.push(await keystrokeCost());
			const key = median(costs);
			t.log(`one keystroke in a plain note: ${key.toFixed(2)} ms (median of 3 x 100), of which the plugin adds ${(key - baseline.plainKey).toFixed(2)} ms`);
			t.check(key - baseline.plainKey < LIMIT.keystroke, `the plugin adds ${(key - baseline.plainKey).toFixed(2)} ms to a keystroke in a plain note`);
		});

		await t.step(`${device}: type 200 characters in today's note at ${RATE}x`, async () => {
			await obs.eval(`window.__perf.open(${JSON.stringify(TODAY)}, window.__perf.drawn.today)`);
			const costs = [];
			for (let i = 0; i < 3; i++) costs.push(await keystrokeCost());
			const key = median(costs);
			t.log(`one keystroke in today's note: ${key.toFixed(2)} ms (median of 3 x 100), of which the plugin adds ${(key - baseline.key).toFixed(2)} ms`);
			const typing = await type200();
			t.log(`${typing.typed} characters typed; long tasks: ${typing.long.length}, longest ${ms(max(typing.long))}; key to paint: ${typing.slow} key events took 16 ms or more, longest ${ms(typing.slowest)}`);
			t.check(typing.typed === 200, `typed ${typing.typed} of 200`);
			t.check(key - baseline.key < LIMIT.keystroke, `the plugin adds ${(key - baseline.key).toFixed(2)} ms to a keystroke`);
			t.check(max(typing.long) < LIMIT.longTask, `a long task of ${ms(max(typing.long))} while typing`);
		});

		for (const [name, path, drawn] of [["today's note", TODAY, "today"], ["a plain note", PLAIN, "plain"]]) await t.step(`${device}: what one keystroke and one save cause in ${name}`, async () => {
			await obs.eval(`window.__perf.open(${JSON.stringify(path)}, window.__perf.drawn.${drawn})`);
			await obs.eval(`(() => { const e = window.__perf.view().editor; e.setCursor({ line: 2, ch: e.getLine(2).length }); e.focus(); return true; })()`);
			await obs.eval(`(() => {
				const P = window.__perf, plugin = app.plugins.getPlugin(${JSON.stringify(ID)});
				P.count = { changes: 0 };
				const bump = (key) => (P.count[key] = (P.count[key] ?? 0) + 1);
				// Reads and writes are counted by who asked: the plugin (its code is on the stack) or Obsidian.
				const who = () => (new Error().stack.includes(${JSON.stringify(ID)}) ? "plugin" : "obsidian");
				const vault = app.vault;
				const cachedRead = vault.cachedRead, process = vault.process;
				vault.cachedRead = function (...a) { bump("cachedRead by " + who()); return cachedRead.apply(this, a); };
				vault.process = function (...a) { bump("process by " + who()); return process.apply(this, a); };
				let proto = document.createElement("div");
				while (!Object.prototype.hasOwnProperty.call(proto, "empty")) proto = Object.getPrototypeOf(proto);
				const empty = proto.empty;
				// A panel's redraw empties it, and an area's redraw empties the area: count each by the panel or area it is.
				proto.empty = function () {
					if (this.classList?.contains("fn-panel")) bump("draw " + this.dataset.panel);
					else if (this.classList?.contains("fn-area")) bump("area " + [...this.classList].find((c) => c.startsWith("fn-area-")).slice(8));
					return empty.call(this);
				};
				const stop = plugin.journal.onChange(() => P.count.changes++);
				P.uncount = () => { delete vault.cachedRead; delete vault.process; proto.empty = empty; stop(); };
				P.saved = 0;
				P.savedRef = app.metadataCache.on("changed", (file) => { if (file.path === ${JSON.stringify(path)}) P.saved++; });
				return true;
			})()`);
			const snap = () => obs.eval(`({ ...window.__perf.count, saved: window.__perf.saved })`);
			try {
				for (let i = 0; i < 3; i++) {
					const start = await snap();
					await obs.cdp("Input.dispatchKeyEvent", { type: "keyDown", text: "x", key: "x", unmodifiedText: "x" });
					await obs.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "x" });
					await sleep(300);
					const key = await snap();
					for (let j = 0; j < 50 && (await snap()).saved === key.saved; j++) await sleep(100);
					await sleep(1000);
					const saved = await snap();
					const diff = (a, b) => Object.fromEntries(Object.keys(b).filter((k) => k !== "saved" && b[k] !== (a[k] ?? 0)).map((k) => [k, b[k] - (a[k] ?? 0)]));
					t.log(`keystroke ${i + 1}: ${JSON.stringify(diff(start, key))}; its save: ${JSON.stringify(diff(key, saved))}`);
					t.check(saved.saved > key.saved, "the note was not saved");
					// A keystroke asks nothing of the plugin. A save reads at most Tomorrow's file, and redraws nothing that did not change.
					const plugin = (counts, prefix) => Object.entries(counts).filter(([k]) => k.startsWith(prefix)).reduce((sum, [, n]) => sum + n, 0);
					const k = diff(start, key), sv = diff(key, saved);
					t.check(plugin(k, "cachedRead by plugin") + plugin(k, "process by plugin") + plugin(k, "draw ") + plugin(k, "area ") === 0, `a keystroke: ${JSON.stringify(k)}`);
					t.check(plugin(sv, "cachedRead by plugin") <= 2 && plugin(sv, "process by plugin") === 0 && plugin(sv, "draw ") + plugin(sv, "area ") === 0, `a save: ${JSON.stringify(sv)}`);
				}
			} finally {
				await obs.eval(`(() => { window.__perf.uncount(); app.metadataCache.offref(window.__perf.savedRef); return true; })()`);
			}
		});

		await t.step(`${device}: move day to day with the bar's next button at ${RATE}x`, async () => {
			await obs.eval(`window.__perf.open(${JSON.stringify(TODAY)}, window.__perf.drawn.today)`);
			const m = report("next day with the bar", await nextDays(`() => window.__perf.view().containerEl.querySelector(".fn-bar [data-action=next]").click()`, "window.__perf.drawn.day"));
			t.log(`  the plugin adds ${ms(m - baseline.day)} to Obsidian's own ${ms(baseline.day)}`);
			t.check(m < LIMIT.nextDay, `the next day took ${ms(m)}`);
		});

		await t.step(`${device}: open the calendar at ${RATE}x`, async () => {
			await obs.eval(`window.__perf.open(${JSON.stringify(TODAY)}, window.__perf.drawn.today)`);
			const runs = [];
			for (let i = 0; i < RUNS; i++) {
				runs.push(
					await slow(() =>
						obs.eval(`(async () => {
							const P = window.__perf, long0 = P.long.length;
							const t0 = performance.now();
							P.view().containerEl.querySelector(".fn-bar [data-action=calendar]").click();
							await P.until(() => document.querySelectorAll(".modal.fn-calendar .fn-cal-cell").length >= 28);
							const drawn = performance.now();
							await P.frame();
							return { drawn: drawn - t0, painted: performance.now() - t0, long: P.long.slice(long0).map((e) => e.duration) };
						})()`),
					),
				);
				await obs.eval(`(async () => { document.querySelectorAll('.modal-container .modal-header-button, .modal-container .modal-close-button').forEach((b) => b.click()); await new Promise((r) => setTimeout(r, 400)); return true; })()`);
			}
			const m = report("open the calendar", runs);
			t.check(m < LIMIT.calendar, `the calendar took ${ms(m)}`);
		});
	} finally {
		await obs.throttle(1).catch(() => {});
		await obs.eval(RESTORE);
	}
}
