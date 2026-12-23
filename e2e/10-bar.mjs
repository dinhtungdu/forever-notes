// The bar on journal notes, the calendar, the commands and the Home button, on Friday 2026-12-11.
// Screenshots go to `.amp/in/artifacts/bar/<name>-<desktop|mobile>.png` in the repo.
import { copyFileSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { repo } from "../scripts/lib/obsidian.mjs";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const QUICK_ITEM = "mobileQuickRibbonItem";

/** The day files with text under `# <Weekday> <year>` in `month` (1 to 12), read straight from the fixture, without the plugin's rules. */
function writtenInFixture(year, month) {
	const daily = join(repo, "fixtures/vault/Daily");
	const prefix = String(month).padStart(2, "0") + "-";
	return readdirSync(daily)
		.filter((name) => name.startsWith(prefix))
		.filter((name) => {
			const lines = readFileSync(join(daily, name), "utf8").split("\n");
			const at = lines.findIndex((line) => new RegExp(`^# [A-Za-z]+day ${year}$`).test(line));
			if (at < 0) return false;
			const end = lines.findIndex((line, index) => index > at && line.startsWith("# "));
			return lines.slice(at + 1, end < 0 ? undefined : end).some((line) => line.trim() !== "");
		})
		.map((name) => `Daily/${name}`)
		.sort();
}

export default async function (obs, t) {
	const device = obs.mobile ? "mobile" : "desktop";
	const artifacts = join(repo, ".amp/in/artifacts/bar");
	mkdirSync(artifacts, { recursive: true });
	const shot = async (name) => {
		await obs.eval(`(async () => {
			const view = app.workspace.getMostRecentLeaf().view;
			view.contentEl.querySelectorAll('.cm-scroller, .markdown-preview-view').forEach((e) => (e.scrollTop = 0));
			await new Promise((r) => setTimeout(r, 300));
			return true;
		})()`);
		copyFileSync(await obs.screenshot(`bar-${name}-${device}`), join(artifacts, `${name}-${device}.png`));
	};
	const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

	const open = (path) =>
		obs.eval(`(async () => {
			await app.workspace.getLeaf(false).openFile(app.vault.getFileByPath(${JSON.stringify(path)}));
			await new Promise((r) => setTimeout(r, 700));
			return true;
		})()`);
	const active = () => obs.eval(`app.workspace.getActiveFile()?.path`);
	const bar = () => `app.workspace.getMostRecentLeaf().view.containerEl.querySelector('.fn-bar')`;
	/** What the bar shows right now: the trail's labels, and which buttons it has. */
	const look = () =>
		obs.eval(`(() => {
			const bar = ${bar()};
			const has = (action) => !!bar.querySelector('[data-action=' + action + ']');
			// Only the steps on screen: a phone shows the last one alone.
			return { trail: [...bar.querySelectorAll('.fn-trail-item')].filter((e) => e.getClientRects().length > 0).map((e) => e.textContent), text: bar.querySelector('.fn-trail').innerText.trim(), previous: has('previous'), next: has('next'), calendar: has('calendar') };
		})()`);
	const press = (selector) =>
		obs.eval(`(async () => {
			const el = ${bar()}.querySelector(${JSON.stringify(selector)});
			if (!el) return false;
			el.click();
			await new Promise((r) => setTimeout(r, 700));
			return true;
		})()`);
	const closeModals = () => obs.eval(`(async () => { document.querySelectorAll('.modal-container .modal-header-button').forEach((b) => b.click()); await new Promise((r) => setTimeout(r, 500)); return !document.querySelector('.modal.fn-calendar'); })()`);
	const command = (id) =>
		obs.eval(`(async () => {
			const ok = app.commands.executeCommandById('forever-notes:' + ${JSON.stringify(id)});
			await new Promise((r) => setTimeout(r, 700));
			return ok;
		})()`);

	await obs.eval(`(async () => {
		for (let i = 0; i < 100 && !app.vault.getMarkdownFiles().every((f) => app.metadataCache.getFileCache(f)); i++) await new Promise((r) => setTimeout(r, 100));
		return true;
	})()`);

	await t.step(`${device}: the trail stops one step above the page, and shows previous and next only where Markup has them`, async () => {
		const cases = [
			["Daily/12-11.md", ["✱ Home", "Years", "Q4", "December"], true],
			["✱ December.md", ["✱ Home", "Years", "Q4"], true],
			["✱ Q4.md", ["✱ Home", "Years"], true],
			["✱ Years.md", ["✱ Home"], false],
			["✱ Home.md", [], false],
		];
		for (const [path, full, around] of cases) {
			await open(path);
			const seen = await look();
			const trail = obs.mobile ? full.slice(-1) : full;
			t.check(JSON.stringify(seen.trail) === JSON.stringify(trail), `${path}: trail ${JSON.stringify(seen.trail)}`);
			// On a phone the trail reads exactly its last step, with no separator or part of another step.
			if (obs.mobile) t.check(seen.text === (trail[0] ?? ""), `${path}: the trail reads ${JSON.stringify(seen.text)}`);
			t.check(seen.previous === around && seen.next === around && seen.calendar, `${path}: buttons ${JSON.stringify(seen)}`);
		}
		await open("Daily/12-11.md");
		await shot("day");
		await open("✱ December.md");
		await shot("month");
		await open("✱ Years.md");
		await shot("years");
	});

	await t.step(`${device}: tapping a trail item opens that place in the same leaf`, async () => {
		await open("Daily/12-11.md");
		const leaves = () => obs.eval(`app.workspace.getLeavesOfType('markdown').length`);
		for (const [label, path] of [["December", "✱ December.md"], ["Q4", "✱ Q4.md"], ["Years", "✱ Years.md"], ["✱ Home", "✱ Home.md"]]) {
			await open("Daily/12-11.md");
			const clicked = await obs.eval(`(async () => {
				const el = [...${bar()}.querySelectorAll('.fn-trail-item')].find((e) => e.textContent === ${JSON.stringify(label)});
				if (!el) return false;
				el.click();
				await new Promise((r) => setTimeout(r, 700));
				return true;
			})()`);
			t.check(clicked, `no trail item "${label}"`);
			t.check((await active()) === path, `"${label}" opened ${await active()}`);
			t.check((await leaves()) === 1, "a trail item opened a new leaf");
		}
	});

	await t.step(`${device}: previous and next go round the year`, async () => {
		const go = async (from, button, to) => {
			await open(from);
			t.check(await press(`[data-action=${button}]`), `${from}: no ${button} button`);
			t.check((await active()) === to, `${from} ${button}: opened ${await active()}, not ${to}`);
		};
		await go("Daily/12-31.md", "next", "Daily/01-01.md");
		await go("Daily/01-01.md", "previous", "Daily/12-31.md");
		await go("Daily/02-28.md", "next", "Daily/02-29.md");
		await go("Daily/12-11.md", "next", "Daily/12-12.md");
		await go("✱ December.md", "next", "✱ January.md");
		await go("✱ January.md", "previous", "✱ December.md");
		await go("✱ Q4.md", "next", "✱ Q1.md");
		await go("✱ Q1.md", "previous", "✱ Q4.md");
	});

	await t.step(`${device}: the bar fits one line, and the buttons are never cut off`, async () => {
		for (const path of ["Daily/12-11.md", "✱ December.md"]) {
			await open(path);
			const box = await obs.eval(`(() => {
				const bar = ${bar()};
				const row = bar.querySelector('.fn-bar-row').getBoundingClientRect();
				const view = bar.getBoundingClientRect();
				const rect = (e) => e.getBoundingClientRect();
				return {
					view: [Math.round(view.left), Math.round(view.right)],
					buttons: [...bar.querySelectorAll('.fn-bar-button')].map((e) => [Math.round(rect(e).left), Math.round(rect(e).right), Math.round(rect(e).width), Math.round(rect(e).height)]),
					items: [...bar.querySelectorAll('.fn-trail-item')].filter((e) => e.getClientRects().length > 0).map((e) => Math.round(rect(e).height)),
					row: [Math.round(row.height)],
					// On a phone: the right edge of Obsidian's left header button and the left edge of its right ones. With Android's
					// native interface, Android draws the right ones over the end of the header, \`--native-header-actions-width\` wide.
					header: (() => {
						const left = bar.parentElement.querySelector('.view-header-left')?.getBoundingClientRect().right;
						const actions = bar.parentElement.querySelector('.view-actions')?.getBoundingClientRect();
						if (left === undefined || !actions) return [];
						const native = document.body.hasClass('has-native-chrome') ? parseFloat(getComputedStyle(document.body).getPropertyValue('--native-header-actions-width')) : NaN;
						return [Math.round(left), Math.round(Number.isNaN(native) ? actions.left : actions.right - native)];
					})(),
				};
			})()`);
			if (obs.mobile) t.check(box.header[0] <= box.view[0] && box.view[1] <= box.header[1], `${path}: the bar is not between the header's buttons: ${JSON.stringify(box)}`);
			t.check(box.buttons.length === 3, `${path}: ${box.buttons.length} buttons`);
			t.check(box.buttons.every(([left, right, w, h]) => w >= 32 && h >= 32 && left >= box.view[0] && right <= box.view[1]), `${path}: buttons ${JSON.stringify(box)}`);
			t.check(box.row[0] <= 48 && box.items.every((h) => h >= 32), `${path}: bar is more than one line: ${JSON.stringify(box)}`);
		}
	});

	await t.step(`${device}: the calendar's dots for December 2026 match the days written`, async () => {
		await open("Daily/12-11.md");
		t.check(await press("[data-action=calendar]"), "no calendar button");
		const read = () =>
			obs.eval(`(() => {
				const modal = document.querySelector('.modal.fn-calendar');
				const cells = [...modal.querySelectorAll('.fn-cal-cell')];
				const name = (c) => c.getAttribute('aria-label');
				return {
					title: modal.querySelector('.fn-cal-title').textContent,
					days: cells.map(name),
					dots: cells.filter((c) => c.classList.contains('has-dot')).map(name),
					today: cells.filter((c) => c.classList.contains('is-today')).map(name),
					later: cells.filter((c) => c.classList.contains('is-later')).map(name),
					years: [...modal.querySelectorAll('.fn-cal-year')].map((e) => e.textContent),
					selected: [...modal.querySelectorAll('.fn-cal-year.is-selected')].map((e) => e.textContent),
					weekdays: [...modal.querySelectorAll('.fn-cal-weekday')].length,
				};
			})()`);
		const path = (label) => {
			const [month, day] = label.split(" ");
			return `Daily/${String(MONTHS.indexOf(month) + 1).padStart(2, "0")}-${day.padStart(2, "0")}.md`;
		};
		const seen = await read();
		t.check(seen.title === "December 2026" && seen.days.length === 31 && seen.weekdays === 7, JSON.stringify(seen.title));
		t.check(JSON.stringify(seen.years) === '["2024","2025","2026"]' && JSON.stringify(seen.selected) === '["2026"]', `year chips ${seen.years} ${seen.selected}`);
		const fromPlugin = await obs.eval(`[...app.plugins.getPlugin('forever-notes').journal.daysWritten(2026, { kind: 'month', month: 12 })].sort()`);
		const dots = seen.dots.map(path).sort();
		t.check(dots.length > 5, `only ${dots.length} dots`);
		t.check(JSON.stringify(dots) === JSON.stringify(fromPlugin), `dots ${dots} vs daysWritten ${fromPlugin}`);
		t.check(JSON.stringify(dots) === JSON.stringify(writtenInFixture(2026, 12)), `dots ${dots} vs the fixture files`);
		t.check(!seen.dots.includes("December 12"), "12-12 has only an empty heading: no dot");
		t.check(JSON.stringify(seen.today) === '["December 11"]', `today ${seen.today}`);
		t.check(seen.later.length === 20 && seen.later[0] === "December 12" && seen.later.at(-1) === "December 31", `later days ${seen.later}`);
		await shot("calendar");
	});

	await t.step(`${device}: the calendar moves by month and year, and keeps today outlined only in today's month`, async () => {
		const title = () => obs.eval(`document.querySelector('.modal.fn-calendar .fn-cal-title').textContent`);
		const click = (selector, nth = 0) =>
			obs.eval(`(async () => {
				const el = document.querySelectorAll(${JSON.stringify(`.modal.fn-calendar ${selector}`)})[${nth}];
				if (!el) return false;
				el.click();
				await new Promise((r) => setTimeout(r, 300));
				return true;
			})()`);
		const count = (cls) => obs.eval(`document.querySelectorAll('.modal.fn-calendar .fn-cal-cell.${cls}').length`);
		t.check(await click('[aria-label="Previous month"]'), "no previous month button");
		t.check((await title()) === "November 2026" && (await count("is-later")) === 0 && (await count("is-today")) === 0, `${await title()}`);
		for (let i = 0; i < 11; i++) await click('[aria-label="Previous month"]');
		t.check((await title()) === "December 2025", `going back over New Year: ${await title()}`);
		for (let i = 0; i < 13; i++) await click('[aria-label="Next month"]');
		t.check((await title()) === "January 2027" && (await count("is-later")) === 31, `going forward over New Year: ${await title()}`);
		await click('[aria-label="Previous month"]');
		t.check(await click(".fn-cal-year", 1), "no 2025 chip");
		t.check((await title()) === "December 2025" && (await count("is-later")) === 0 && (await count("is-today")) === 0, `2025 chip: ${await title()}`);
		const dotted = await obs.eval(`[...document.querySelectorAll('.modal.fn-calendar .fn-cal-cell.has-dot')].map((c) => c.getAttribute('aria-label')).length`);
		const expected = await obs.eval(`app.plugins.getPlugin('forever-notes').journal.daysWritten(2025, { kind: 'month', month: 12 }).size`);
		t.check(dotted === expected && expected > 0, `2025 dots ${dotted}, daysWritten ${expected}`);
		t.check(dotted === writtenInFixture(2025, 12).length, `2025 dots vs the fixture: ${dotted}`);
		await closeModals();
	});

	await t.step(`${device}: tapping a day opens its file, and Today opens today`, async () => {
		await open("✱ Years.md");
		await press("[data-action=calendar]");
		t.check(
			await obs.eval(`(async () => {
				const el = document.querySelector('.modal.fn-calendar .fn-cal-cell[aria-label="December 3"]');
				if (!el) return false;
				el.click();
				await new Promise((r) => setTimeout(r, 700));
				return true;
			})()`),
			"no December 3",
		);
		t.check((await active()) === "Daily/12-03.md", `opened ${await active()}`);
		await sleep(500);
		t.check(!(await obs.eval(`!!document.querySelector('.modal.fn-calendar')`)), "the calendar stays open after a tap");
		// A day with no file yet (01-13) is made on tap, as `openPlace` does.
		await open("Daily/12-03.md");
		await press("[data-action=calendar]");
		await obs.eval(`(async () => {
			const modal = document.querySelector('.modal.fn-calendar');
			for (let i = 0; i < 11; i++) { modal.querySelector('[aria-label="Previous month"]').click(); await new Promise((r) => setTimeout(r, 50)); }
			return true;
		})()`);
		await obs.eval(`(async () => {
			const modal = document.querySelector('.modal.fn-calendar');
			modal.querySelector('.fn-cal-foot button').click();
			await new Promise((r) => setTimeout(r, 700));
			return true;
		})()`);
		t.check((await active()) === "Daily/12-11.md", `Today opened ${await active()}`);
	});

	await t.step(`${device}: commands go previous, next, out, in, calendar and Home`, async () => {
		await open("Daily/12-31.md");
		t.check(await command("next"), "next is not offered on a day");
		t.check((await active()) === "Daily/01-01.md", `next: ${await active()}`);
		await command("previous");
		t.check((await active()) === "Daily/12-31.md", `previous: ${await active()}`);
		await command("zoom-out");
		t.check((await active()) === "✱ December.md", `zoom out: ${await active()}`);
		await command("zoom-in"); // December holds today, so it opens today
		t.check((await active()) === "Daily/12-11.md", `zoom in on December: ${await active()}`);
		await open("✱ Q1.md");
		await command("zoom-in"); // Q1 does not hold today: its first month
		t.check((await active()) === "✱ January.md", `zoom in on Q1: ${await active()}`);
		await open("✱ Years.md");
		t.check(!(await obs.eval(`app.commands.commands['forever-notes:next'].checkCallback(true)`)), "next is offered on Years");
		await command("zoom-in");
		t.check((await active()) === "✱ Q4.md", `zoom in on Years: ${await active()}`);
		await command("calendar");
		t.check(await obs.eval(`!!document.querySelector('.modal.fn-calendar')`), "the calendar did not open");
		await closeModals();
		await command("home");
		t.check((await active()) === "✱ Home.md", `home: ${await active()}`);
		const hotkeys = await obs.eval(`['previous','next','zoom-out','zoom-in','calendar','home'].map((id) => (app.hotkeyManager.getDefaultHotkeys('forever-notes:' + id) ?? []).length)`);
		t.check(hotkeys.every((n) => n === 0), `default hotkeys: ${hotkeys}`);
		// A phone's bottom bar can hold any command since Obsidian 1.16, and shows a question mark for one without an icon.
		const icons = await obs.eval(`['previous','next','zoom-out','zoom-in','calendar','home'].map((id) => app.commands.findCommand('forever-notes:' + id)?.icon)`);
		t.check(JSON.stringify(icons) === JSON.stringify(["chevron-left", "chevron-right", "zoom-out", "zoom-in", "calendar", "home"]), `command icons: ${icons}`);
	});

	await t.step(`${device}: the ✱ Home ribbon item opens ✱ Home`, async () => {
		await open("Daily/12-11.md");
		const clicked = await obs.eval(`(async () => {
			const item = app.workspace.leftRibbon.items.find((i) => i.title === '✱ Home');
			if (!item || item.icon !== 'home') return false;
			item.callback(new MouseEvent('click'));
			await new Promise((r) => setTimeout(r, 700));
			return true;
		})()`);
		t.check(clicked, "no ribbon item ✱ Home with the home icon");
		t.check((await active()) === "✱ Home.md", `opened ${await active()}`);
	});

	await t.step(`${device}: a plain note's bar shows its hub or ✱ Home, and the calendar, and follows changes`, async () => {
		const HEALTH = "✱ Health.md";
		const original = await obs.eval(`app.vault.read(app.vault.getFileByPath(${JSON.stringify(HEALTH)}))`);
		const theme = await obs.eval(`app.vault.getConfig("theme") ?? null`);
		const write = (path, text) =>
			obs.eval(`(async () => {
				const file = app.vault.getFileByPath(${JSON.stringify(path)});
				if (file) await app.vault.modify(file, ${JSON.stringify(text)});
				else { if (!app.vault.getFolderByPath("Projects")) await app.vault.createFolder("Projects"); await app.vault.create(${JSON.stringify(path)}, ${JSON.stringify(text)}); }
				await new Promise((r) => setTimeout(r, 800));
				return true;
			})()`);
		/** The bar's steps as shown, the buttons it has, and whether any panel is drawn above or below the text. */
		const plain = () =>
			obs.eval(`(() => {
				const view = app.workspace.getMostRecentLeaf().view, bar = view.containerEl.querySelector('.fn-bar');
				return {
					trail: [...bar.querySelectorAll('.fn-trail-item')].filter((e) => e.getClientRects().length > 0).map((e) => e.textContent),
					buttons: [...bar.querySelectorAll('[data-action]')].map((e) => e.dataset.action),
					areas: view.containerEl.querySelectorAll('.fn-area-above, .fn-area-below').length,
				};
			})()`);
		const tapStep = () =>
			obs.eval(`(async () => {
				const el = ${bar()}.querySelector('.fn-trail-item');
				if (!el) return false;
				el.click();
				await new Promise((r) => setTimeout(r, 700));
				return true;
			})()`);
		const expect = async (path, trail, why) => {
			const seen = await plain();
			t.check(JSON.stringify(seen.trail) === JSON.stringify(trail) && JSON.stringify(seen.buttons) === '["calendar"]' && seen.areas === 0, `${path} ${why}: ${JSON.stringify(seen)}`);
		};
		try {
			// No hub: ✱ Home. Tapping it opens ✱ Home in the same leaf.
			await write("Projects/Loose note.md", "Nothing links here.\n");
			await open("Projects/Loose note.md");
			await expect("Projects/Loose note.md", ["✱ Home"], "has no hub");
			await shot("plain-home");
			t.check(await tapStep(), "no step on the plain bar");
			t.check((await active()) === "✱ Home.md", `the ✱ Home step opened ${await active()}`);
			t.check((await obs.eval(`app.workspace.getLeavesOfType('markdown').length`)) === 1, "the step opened a new leaf");

			// A main hub names ✱ Home.
			await open(HEALTH);
			await expect(HEALTH, ["✱ Home"], "is a main hub");

			// Health gathers #health and links a sub-hub. The note links House and carries #health: Home lists Health first.
			await write(HEALTH, original.replace("#hub", "#hub #health") + "\n[[✱ Running]]\n");
			await write("✱ Running.md", "# Running\n\n#hub\n");
			await write("Projects/Kitchen renovation.md", "#health/back\n\nQuotes for [[✱ House]] by January.\n");
			await open("✱ Running.md");
			await expect("✱ Running.md", ["✱ Health"], "is Health's sub-hub");
			await open("Projects/Kitchen renovation.md");
			await expect("Projects/Kitchen renovation.md", ["✱ Health"], "links House and carries Health's tag");
			await shot("plain-hub");

			// Its own tag goes: the bar follows, to the hub it links.
			await write("Projects/Kitchen renovation.md", "Quotes for [[✱ House]] by January.\n");
			await expect("Projects/Kitchen renovation.md", ["✱ House"], "only links House");
			t.check(await tapStep(), "no hub step");
			t.check((await active()) === "✱ House.md", `the hub step opened ${await active()}`);

			// A hub changes: Health stops gathering #health, and a note tagged #health falls back to ✱ Home.
			await write("Projects/Kitchen renovation.md", "#health\n");
			await open("Projects/Kitchen renovation.md");
			await expect("Projects/Kitchen renovation.md", ["✱ Health"], "carries #health");
			await write(HEALTH, original);
			await expect("Projects/Kitchen renovation.md", ["✱ Home"], "after Health dropped #health");

			// Light and dark, at this size.
			await open("Projects/Loose note.md");
			await obs.eval(`(async () => { app.changeTheme("obsidian"); await new Promise((r) => setTimeout(r, 600)); return true; })()`);
			await shot("plain-home-dark");
		} finally {
			await obs.eval(`(async () => {
				app.vault.setConfig("theme", ${JSON.stringify(theme)});
				app.workspace.detachLeavesOfType("markdown");
				await app.vault.modify(app.vault.getFileByPath(${JSON.stringify(HEALTH)}), ${JSON.stringify(original)});
				for (const path of ["Projects/Loose note.md", "Projects/Kitchen renovation.md", "✱ Running.md", "Projects"]) { const f = app.vault.getAbstractFileByPath(path); if (f) await app.vault.delete(f, true); }
				await new Promise((r) => setTimeout(r, 500));
				return true;
			})()`);
		}
	});

	// With Android's native interface, Obsidian hides "Quick access ribbon item" and its bottom bar holds commands, so the setting
	// points there instead of offering its button.
	if (obs.native)
		await t.step(`${device}: with the native interface, the setting points to the bottom bar's commands`, async () => {
			try {
				await obs.eval(`(async () => { app.setting.open(); app.setting.openTabById('forever-notes'); await new Promise((r) => setTimeout(r, 800)); return true; })()`);
				const seen = await obs.eval(`(() => { const el = app.setting.activeTab.containerEl; return { text: el.textContent, buttons: el.querySelectorAll('.setting-item button').length }; })()`);
				t.check(seen.text.includes("Settings › Interface › Controls › Navigation") && seen.text.includes("Open ✱ Home"), `the setting says: ${seen.text}`);
				t.check(seen.buttons === 0, `the setting still has ${seen.buttons} buttons`);
				await shot("home-setting-native");
			} finally {
				await obs.eval(`(() => { app.setting.close(); return true; })()`);
			}
		});

	if (!obs.native) await t.step(`${device}: the setting makes ✱ Home the last button of the bottom bar`, async () => {
		const config = () => obs.eval(`app.vault.getConfig(${JSON.stringify(QUICK_ITEM)}) ?? ''`);
		const id = await obs.eval(`app.workspace.leftRibbon.items.find((i) => i.title === '✱ Home').id`);
		await obs.eval(`(() => { app.vault.setConfig(${JSON.stringify(QUICK_ITEM)}, ''); return true; })()`);
		try {
			await obs.eval(`(async () => { app.setting.open(); app.setting.openTabById('forever-notes'); await new Promise((r) => setTimeout(r, 800)); return true; })()`);
			await obs.tab("vault"); // Settings opens its own window on desktop, which the driver follows
			const button = () => obs.eval(`(() => { const b = app.setting.activeTab.containerEl.querySelector('.setting-item button'); return b && { text: b.textContent, disabled: b.disabled }; })()`);
			const before = await button();
			t.check(before?.text === "Set as last button" && !before.disabled, `before: ${JSON.stringify(before)}`);
			t.check((await obs.eval(`app.setting.activeTab.containerEl.textContent`)).includes("Quick access ribbon item"), "the text should say it can be picked by hand");
			t.check((await config()) === "", "the setting was already on");
			await obs.eval(`(async () => { app.setting.activeTab.containerEl.querySelector('.setting-item button').click(); await new Promise((r) => setTimeout(r, 500)); return true; })()`);
			t.check((await config()) === id, `the config is ${await config()}, not ${id}`);
			const after = await button();
			t.check(after?.text === "✓ Set" && after.disabled, `after: ${JSON.stringify(after)}`);
			await obs.eval(`(async () => { app.setting.close(); await new Promise((r) => setTimeout(r, 500)); return true; })()`);
			await obs.tab("vault");

			if (obs.mobile) {
				await open("Daily/12-11.md");
				const last = () => obs.eval(`(() => { const e = document.querySelector('.mobile-navbar-actions').lastElementChild; return { icon: !!e.querySelector('svg.lucide-home'), count: document.querySelectorAll('.mobile-navbar-action').length }; })()`);
				t.check((await last()).icon, `the last button of the bottom bar is not the home icon: ${JSON.stringify(await last())}`);
				await shot("bottom-bar");
				// A real tap, sent as input at the button's place on screen.
				const at = await obs.eval(`(() => { const b = document.querySelector('.mobile-navbar-actions').lastElementChild.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
				for (const type of ["mousePressed", "mouseReleased"]) await obs.cdp("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
				await sleep(800);
				t.check((await active()) === "✱ Home.md", `tapping the last button opened ${await active()}`);
			}
		} finally {
			await obs.tab("vault");
			await obs.eval(`(() => { app.setting.close(); app.vault.setConfig(${JSON.stringify(QUICK_ITEM)}, ''); return true; })()`);
			await sleep(300);
		}
	});
}
