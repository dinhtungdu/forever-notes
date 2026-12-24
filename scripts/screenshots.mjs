// `npm run screenshots`: the pictures in the README. Starts the e2e harness in native mode on Obsidian 1.16.2 (the layout
// Android phones get since 1.16), writes demo notes into its throwaway vault, opens each screen, and puts the screens
// together, three phones to a row, in `docs/`. The phone is the size of Tung's (412x915), with Android's screen edges.
// The harness draws stand-ins for Android's header buttons; this script also draws one for Android's bottom bar, for the
// pictures only. The clock is on Friday 2026-12-11, as in e2e. Env: FN_E2E_PORT (default 9450), FN_E2E_KEEP=1 keeps the
// temp vault and the single screens (in its `shots` folder).
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { repo, startObsidian } from "./lib/obsidian.mjs";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** What was written in 2026 on the days around today. Days in Nov 11 to Dec 12 that are not here have no 2026 entry. */
const DAYS_2026 = {
	"11-12": "- ○ Parents' evening at school, 6pm\n- Bo lost his first tooth",
	"11-14": "- ✱ Mai's birthday. Cake, candles and the whole family\n- [x] Pick up the cake",
	"11-15": "- Slow morning. Pancakes and the crossword",
	"11-17": "- [x] Renew the car insurance\n- Planning meeting ran long [[✱ Career]]",
	"11-19": "- ○ Yoga with Linh\n- Started *The Remains of the Day*",
	"11-21": "- Raked the leaves in the back garden [[✱ House]]\n- [x] Fix the squeaky gate",
	"11-22": "- Soup weekend. Made a big pot of pho",
	"11-24": "- ✱ Got the go-ahead for the new project [[✱ Career]]\n- [x] Book the flights for Christmas",
	"11-26": "- ○ Dentist at 9am\n- [ ] Send Linh the photos from the lake",
	"11-28": "- Christmas lights went up. Bo picked the star\n- [x] Buy a new extension cord",
	"11-29": "- Long call with Grandma",
	"12-01": "- [x] Pay the heating bill\n- Ran 5k before work [[✱ Health]]",
	"12-02": "- ○ Team lunch at the noodle place",
	"12-03": "- Rain all afternoon. Read by the window\n- [x] Return the library books",
	"12-05": "- ✱ Bo rode his bike without help\n- [x] Clean out the garage",
	"12-06": "- Baked bread. Second try, much better",
	"12-07": "- [x] Order the Christmas cards\n- ○ Piano lesson for Bo",
	"12-09": "- [ ] Fix the dripping tap in the bathroom\n- Budget check: on track for the spring trip [[✱ Money]]",
	"12-12": "- ○ Christmas market with Bo at 10\n- [ ] Bake the ginger biscuits",
};

/** Whole notes, written as they are. */
const NOTES = {
	"Daily/12-11.md": `# Friday 2026

- ✱ First snow of the winter
- [x] Pick up the coats from the cleaner
- [ ] Call Grandma about Christmas
- ○ Dinner at Mai's parents, 7pm
- Long walk by the river [[✱ Health]]

# Thursday 2025

- ○ Office party at the boathouse
- Made ginger tea for the whole team

# Wednesday 2024

- ✱ Moved into the house on Linden Street
- Takeaway on the floor between the boxes
`,
	"Daily/12-10.md": `# Thursday 2026

- ✱ Bo's school play. He was a very serious sheep
- [x] Send the tax form
- ○ Dinner with Sam and Priya, 7pm
- Too much dessert, as always

# Wednesday 2025

- Wrapped the presents for the cousins
`,
	"✱ December.md": `# 2026

Top three:
- Christmas at home with the whole family
- Finish the photo book for Mum and Dad
- Rest. No work after the 22nd

# 2025

Top three:
- Learn three carols on the piano
- A quiet Christmas, just us
`,
	"✱ Q4.md": `# 2026

#### Goals
- Run the winter 10k
- Finish the photo book
- Save for the spring trip to Japan

#### Review
- Ran the 10k in 52 minutes
- Photo book is half done

# 2025

#### Goals
- Learn to bake bread

#### Review
- Four loaves, one good one
`,
	"✱ Years.md": `# 2026

- ✱ Bo started school
- Ran my first 10k
- Learned to bake bread

# 2025

- Trip to Hoi An with the whole family
- Started piano lessons

# 2024

- Moved into the house on Linden Street
`,
	"✱ Home.md": `The journal: [[✱ Years]]

- [[✱ Family & Friends]]
- [[✱ Health]]
- [[✱ Career]]
- [[✱ Money]]
- [[✱ Personal Growth]]
- [[✱ House]]
- [[✱ Hobbies]]
`,
	"✱ House.md": `#hub

The house on Linden Street: repairs, the garden and the plans.

- [[Kitchen shelves]]
`,
	"Kitchen shelves.md": `Oak shelves over the counter, for the jars and the cookbooks. Part of [[✱ House]].

- [x] Measure the wall: 180 cm
- [x] Pick the wood
- [ ] Order the brackets
- Oil finish, two coats

A rail under the bottom shelf for the mugs?
`,
};

/** `text` with its 2026 section replaced by `body`, or taken out when `body` is undefined. 2026 is the newest year, so it goes first. */
function with2026(text, date, body) {
	const lines = text.split("\n");
	const at = lines.findIndex((line) => /^# [A-Za-z]+day 2026$/.test(line));
	if (at >= 0) {
		let end = at + 1;
		while (end < lines.length && !lines[end].startsWith("# ")) end++;
		lines.splice(at, end - at);
	}
	const rest = lines.join("\n").replace(/^\n+/, "");
	return body === undefined ? rest : `# ${WEEKDAYS[date.getDay()]} 2026\n\n${body}\n${rest ? `\n${rest}` : ""}`;
}

/** Every note to write: the days from Nov 11 to Dec 12, then the whole notes. */
function demoNotes(vault) {
	const notes = {};
	for (let date = new Date(2026, 10, 11); date <= new Date(2026, 11, 12); date.setDate(date.getDate() + 1)) {
		const key = `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
		const path = `Daily/${key}.md`;
		let text = "";
		try {
			text = readFileSync(join(vault, path), "utf8");
		} catch {}
		notes[path] = with2026(text, date, DAYS_2026[key]);
	}
	return { ...notes, ...NOTES };
}

/** The rows of the README, each saved as one picture: [file, [screen, caption] ...]. */
const ROWS = [
	["docs/day.png", ["today", "Today: open tasks, tomorrow"], ["marks", "An earlier day and its marks"], ["calendar", "The calendar"]],
	["docs/periods.png", ["month", "A month: the days you wrote"], ["quarter", "A quarter: its three months"], ["years", "Years: every day of the year"]],
	["docs/notes.png", ["plain", "Any other note: its hub"], ["hub", "A hub: ✱ Home"], ["home", "✱ Home: your hubs"]],
];

const port = Number(process.env.FN_E2E_PORT ?? 9450);
const obs = await startObsidian({ port, version: "1.16.2", native: true });
console.log(`Obsidian is up on port ${port}; root ${obs.root}`);
try {
	const run = async (js) => {
		const { result, exceptionDetails } = await obs.cdp("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true });
		if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
		return result.value;
	};

	// The demo notes. Wait until the metadata cache has read each one, since the plugin reads headings from it.
	const notes = demoNotes(obs.vault);
	await run(`(async () => {
		const notes = ${JSON.stringify(notes)};
		const pending = new Set(Object.keys(notes));
		const ref = app.metadataCache.on("changed", (file) => pending.delete(file.path));
		for (const [path, text] of Object.entries(notes)) {
			const file = app.vault.getFileByPath(path);
			if (file) await app.vault.modify(file, text);
			else await app.vault.create(path, text);
		}
		for (let i = 0; i < 100 && pending.size; i++) await new Promise((r) => setTimeout(r, 100));
		app.metadataCache.offref(ref);
		await new Promise((r) => setTimeout(r, 1000));
		return true;
	})()`);

	// Android's own font, Roboto, in place of this machine's. No scroll bars: a phone has none. No hover: the desktop's mouse
	// pointer sits somewhere over the page and would highlight what is under it.
	const font = (style) => readFileSync(join(repo, `node_modules/@fontsource-variable/roboto/files/roboto-latin-wght-${style}.woff2`)).toString("base64");
	const css = [
		`@font-face { font-family: "Roboto"; font-style: normal; font-weight: 100 900; src: url(data:font/woff2;base64,${font("normal")}) format("woff2"); }`,
		`@font-face { font-family: "Roboto"; font-style: italic; font-weight: 100 900; src: url(data:font/woff2;base64,${font("italic")}) format("woff2"); }`,
		`body { --font-interface-theme: "Roboto"; --font-text-theme: "Roboto"; }`,
		`::-webkit-scrollbar { display: none; }`,
		`* { pointer-events: none !important; }`,
		// Obsidian's phone emulation leaves room for an iPhone's notch and home bar. Tung's Android phone has a status bar of
		// about 52pt (from where Android draws its header buttons in his screenshot) and a gesture bar of about 24pt.
		`body.emulate-mobile { --safe-area-inset-top: 52px; --safe-area-inset-bottom: 24px; }`,
		// A stand-in for Android's bottom bar, measured on Tung's screenshot (Obsidian 1.16.2, dark): a pill at the bottom left
		// with the tabs button and search, and a rounded + button at the bottom right, on one line. Its colors are Obsidian's:
		// the pill is exactly --interactive-normal, the icons --text-normal and the + button the accent color. Hidden with
		// a modal or a menu open, like the harness's header stand-ins.
		`.fn-shot-nav, .fn-shot-new { position: fixed; z-index: 40; display: flex; align-items: center; justify-content: center; }`,
		`.fn-shot-nav { left: 15px; bottom: 37px; width: 104px; height: 59px; gap: 21px; border-radius: 30px; background: var(--interactive-normal); color: var(--text-normal); }`,
		`.fn-shot-tabs { position: relative; display: flex; }`,
		`.fn-shot-tabs > span { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font: 700 11px Roboto; }`,
		`.fn-shot-new { right: 15px; bottom: 41px; width: 51px; height: 51px; border-radius: 14px; background: var(--color-accent); color: var(--text-on-accent); }`,
		`.is-hidden-nav :is(.fn-shot-nav, .fn-shot-new), body:has(> .modal-container, > .menu) :is(.fn-shot-nav, .fn-shot-new) { display: none; }`,
	].join("\n");
	await run(`(async () => {
		document.head.createEl("style", { text: ${JSON.stringify(css)} });
		await document.fonts.load('16px Roboto');
		await document.fonts.load('italic 16px Roboto');
		// Material's icons, as Android draws them: tabs (a square with the number of tabs), search and add.
		const icon = (body) => '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">' + body + '</svg>';
		document.body.createDiv({ cls: "fn-shot-nav" }).innerHTML =
			'<div class="fn-shot-tabs">' + icon('<rect x="3" y="3" width="18" height="18" rx="3.5" fill="none" stroke="currentColor" stroke-width="2"/>') + '<span>1</span></div>' +
			icon('<path d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14"/>');
		document.body.createDiv({ cls: "fn-shot-new" }).innerHTML = icon('<path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z"/>');
		return true;
	})()`);
	// Tung's phone, 412x915 points. Two pixels per point keeps the pictures small.
	const screen = { width: 412, height: 915 };
	await obs.cdp("Emulation.setDeviceMetricsOverride", { ...screen, deviceScaleFactor: 2, mobile: true });

	const shots = {};
	const shot = async (name) => {
		await run(`(async () => {
			document.querySelectorAll(".notice").forEach((e) => e.remove());
			let tabs = 0;
			app.workspace.iterateRootLeaves(() => tabs++);
			document.querySelector(".fn-shot-tabs > span").textContent = String(tabs);
			await new Promise((r) => setTimeout(r, 500));
			return true;
		})()`);
		const { data } = await obs.cdp("Page.captureScreenshot", { format: "png" });
		writeFileSync(join(obs.shots, `${name}.png`), Buffer.from(data, "base64"));
		shots[name] = data;
	};
	const open = (path) =>
		run(`(async () => {
			await app.workspace.getLeaf(false).openFile(app.vault.getFileByPath(${JSON.stringify(path)}));
			await new Promise((r) => setTimeout(r, 1000));
			document.activeElement?.blur();
			const view = app.workspace.getMostRecentLeaf().view;
			view.contentEl.querySelectorAll(".cm-scroller, .markdown-preview-view").forEach((e) => (e.scrollTop = 0));
			await new Promise((r) => setTimeout(r, 300));
			return true;
		})()`);
	const theme = (name) => run(`(async () => { app.changeTheme(${JSON.stringify(name)}); await new Promise((r) => setTimeout(r, 600)); return true; })()`);
	const tap = (js) => run(`(async () => { (${js}).click(); await new Promise((r) => setTimeout(r, 800)); return true; })()`);
	const bar = `app.workspace.getMostRecentLeaf().view.containerEl.querySelector(".fn-bar")`;
	const closeModal = () => tap(`document.querySelector(".modal-container .modal-header-button")`);

	await theme("moonstone");
	await open("Daily/12-11.md");
	await shot("today");
	// Yesterday, not being edited: Android's own editor toolbar is not drawn here, so no screen shows typing.
	await theme("obsidian");
	await open("Daily/12-10.md");
	await shot("marks");
	await theme("moonstone");
	await open("Daily/12-11.md");
	await tap(`${bar}.querySelector("[data-action=calendar]")`);
	await shot("calendar");
	await closeModal();

	await theme("moonstone");
	await open("✱ December.md");
	await shot("month");
	await open("✱ Q4.md");
	await shot("quarter");
	await theme("obsidian");
	await open("✱ Years.md");
	await shot("years");

	await theme("moonstone");
	await open("Kitchen shelves.md");
	await shot("plain");
	await theme("obsidian");
	await open("✱ House.md");
	await shot("hub");
	await theme("moonstone");
	await open("✱ Home.md");
	await shot("home");

	// Three phones to a row, each with its caption under it, on a clear background so the picture suits GitHub's light and dark modes.
	for (const [file, ...screens] of ROWS) {
		const url = await run(`(async () => {
			const screens = ${JSON.stringify(screens.map(([name, caption]) => ({ data: shots[name], caption })))};
			const scale = 0.6, bezel = 12, radius = 48, gap = 48, pad = 16, line = 46;
			const w = ${screen.width * 2} * scale, h = ${screen.height * 2} * scale, pw = w + 2 * bezel, ph = h + 2 * bezel;
			const canvas = document.createElement("canvas");
			const g = canvas.getContext("2d");
			const font = "500 36px Roboto";
			await document.fonts.load(font);
			// Each caption on one line, or more when it is wider than its phone.
			g.font = font;
			const captions = screens.map(({ caption }) => {
				const lines = [""];
				for (const word of caption.split(" ")) {
					const next = lines.at(-1) ? lines.at(-1) + " " + word : word;
					if (g.measureText(next).width > pw && lines.at(-1)) lines.push(word);
					else lines[lines.length - 1] = next;
				}
				return lines;
			});
			canvas.width = 2 * pad + screens.length * pw + (screens.length - 1) * gap;
			canvas.height = 2 * pad + ph + 24 + Math.max(...captions.map((lines) => lines.length)) * line;
			g.imageSmoothingQuality = "high";
			for (const [i, { data }] of screens.entries()) {
				const img = new Image();
				img.src = "data:image/png;base64," + data;
				await img.decode();
				const x = pad + i * (pw + gap), y = pad;
				g.fillStyle = "#202124";
				g.beginPath(); g.roundRect(x, y, pw, ph, radius + bezel); g.fill();
				g.save();
				g.beginPath(); g.roundRect(x + bezel, y + bezel, w, h, radius); g.clip();
				g.drawImage(img, x + bezel, y + bezel, w, h);
				g.restore();
				g.font = font; g.fillStyle = "#8c8c8c"; g.textAlign = "center"; g.textBaseline = "top";
				captions[i].forEach((text, n) => g.fillText(text, x + pw / 2, y + ph + 24 + n * line));
			}
			return canvas.toDataURL("image/png");
		})()`);
		writeFileSync(join(repo, file), Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
		console.log(`wrote ${file}`);
	}
} finally {
	await obs.stop();
	if (!process.env.FN_E2E_KEEP) rmSync(obs.root, { recursive: true, force: true });
}
