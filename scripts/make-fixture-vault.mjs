// Writes the fixture vault the e2e tests open: `fixtures/vault`. Run it with `npm run fixture`. Both this script and its
// output are committed, and the output must stay the same on every run (a seeded random generator, no real clock).
//
// The vault follows the Forever Notes format of Markup:
// - `Daily/MM-DD.md`: one file per day of the year. Each year is a level 1 heading `# <Weekday> <YYYY>`, newest year first.
//   There is no navigation and no `## Journal` heading. A `##` heading inside a day is the day's own text.
// - `✱ January.md` to `✱ December.md`, `✱ Q1.md` to `✱ Q4.md`, `✱ Years.md` and `✱ Home.md` at the root. Months, quarters
//   and Years hold one `# 2026` section per year. A month has a `Top three:` list, a quarter a `#### Review` heading.
// - Seven hub notes tagged #hub, linked from `✱ Home.md`.
//
// The fixed date of the e2e tests is Friday 2026-12-11 ("today"). Entries run up to that day.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const out = resolve(dirname(fileURLToPath(import.meta.url)), "../fixtures/vault");

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const HUBS = ["✱ Family & Friends", "✱ Health", "✱ Career", "✱ Money", "✱ Personal Growth", "✱ House", "✱ Hobbies"];

/** Days with no file at all, in any year. Every other day of the 366 has a file. */
const MISSING = ["01-13", "03-27", "06-08", "09-21", "10-30", "11-03"];
/** The days of the 30 days before today (Nov 11 to Dec 10) that keep an open task. No other day in that window has one. */
const OPEN_TASK_DAYS = ["11-14", "11-22", "12-02", "12-08", "12-10"];
/** The one day whose year heading has nothing under it: tomorrow, opened but not written yet. */
const EMPTY_2026 = "12-12";

const pad = (n) => String(n).padStart(2, "0");
const key = (month, day) => `${pad(month)}-${pad(day)}`;
const weekday = (year, month, day) => WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
// Month and day as one number, so dates compare: Dec 11 is 1211.
const md = (month, day) => month * 100 + day;
const inOpenTaskWindow = (month, day) => md(month, day) >= 1111 && md(month, day) < 1211;
const isAfterToday = (month, day) => md(month, day) > 1211;

// A small seeded random generator, so every run writes the same files.
function random(seed) {
	let h = 1779033703 ^ seed.length;
	for (let i = 0; i < seed.length; i++) (h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)), (h = (h << 13) | (h >>> 19));
	let a = h >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
const pick = (rand, list) => list[Math.floor(rand() * list.length)];

const PLAIN = [
	"Walked to the market before the rain",
	"Called Mom about the weekend",
	"Coffee with Linh, she is moving to Da Nang",
	"Read two chapters of The Overstory",
	"Fixed the leaky tap in the kitchen",
	"Long run along the river, felt easy",
	"Cooked pho from scratch",
	"Slept badly, too much screen time",
	"Bike ride with Minh to the lake",
	"Rain all day, stayed in and played guitar",
	"Dinner at Uncle Hai's",
	"Quiet morning, tea and the newspaper",
	"Watched the match with the neighbors",
	"Wrote half a page of the plan for next year",
	"Sunday lunch with the family [[✱ Family & Friends]]",
	"Ten minutes of stretching, then a short run [[✱ Health]]",
	"Planning review with Sam [[✱ Career]]",
	"Went through the budget sheet [[✱ Money]]",
	"Journaled about what I want from the year [[✱ Personal Growth]]",
	"Painted the hallway [[✱ House]]",
	"Learned two new chords on the guitar [[✱ Hobbies]]",
];
const TASKS = [
	"Book the dentist",
	"Pay the electricity bill",
	"Reply to Anh about the trip",
	"Renew the bike insurance",
	"Back up the photos",
	"Buy a birthday gift for Dad",
	"Send the tax form",
	"Order new running shoes",
	"Call the plumber",
	"Water the plants",
];
const EVENTS = ["Dinner with the neighbors", "Team offsite", "Dentist at 3pm", "Concert with Mai", "Parents' evening", "Wedding of a cousin"];
const IMPORTANT = ["Signed the lease for the new flat", "Finished the first draft", "Ran my first 10k", "Mom's birthday", "Got the promotion", "Learned how to make bread"];

/**
 * The lines of one day, with the marks `- [ ]`, `- [x]`, `- ○ `, `- ✱ ` and a plain `- `. Open tasks appear in 2026 only on
 * OPEN_TASK_DAYS inside the 30 days before today. Older days and other years have them anywhere.
 */
function dayLines(year, month, day) {
	const rand = random(`${year}-${month}-${day}`);
	const count = 1 + Math.floor(rand() * 4);
	const allowOpen = !(year === 2026 && inOpenTaskWindow(month, day));
	const lines = [];
	for (let i = 0; i < count; i++) {
		const roll = rand();
		if (roll < 0.4) lines.push(`- ${pick(rand, PLAIN)}`);
		else if (roll < 0.58) lines.push(`- [x] ${pick(rand, TASKS)}`);
		else if (roll < 0.7) lines.push(allowOpen ? `- [ ] ${pick(rand, TASKS)}` : `- [x] ${pick(rand, TASKS)}`);
		else if (roll < 0.85) lines.push(`- ○ ${pick(rand, EVENTS)}`);
		else lines.push(`- ✱ ${pick(rand, IMPORTANT)}`);
	}
	if (year === 2026 && OPEN_TASK_DAYS.includes(key(month, day))) lines.push(`- [ ] ${pick(rand, TASKS)}`);
	return lines;
}

const section = (year, month, day, lines) => `# ${weekday(year, month, day)} ${year}\n\n${lines.join("\n")}`.trimEnd();

/** 2026 days written by hand, to cover what the random days do not. */
const HAND_WRITTEN = {
	// Today: every mark, a hub link, and a `##` heading, which counts as the day's own text.
	"12-11": [
		"- ✱ Shipped the first Forever Notes build to my phone",
		"- [x] Back up the photos",
		"- ○ Dinner with the neighbors",
		"- Long run along the river [[✱ Health]]",
		"",
		"## Evening",
		"",
		"- Played guitar for an hour",
		"- Read two chapters of The Overstory",
	],
	"12-10": ["- [ ] Send the tax form", "- [x] Order new running shoes", "- Planning review with Sam [[✱ Career]]"],
	"10-04": ["## The cabin weekend", "", "- Woke up to fog on the lake", "- ✱ Finished the first draft", "- [x] Water the plants"],
};

function dayFile(month, day) {
	const id = key(month, day);
	if (MISSING.includes(id)) return undefined;
	const rand = random(`file-${id}`);
	const leap = id === "02-29";
	const write2026 = id in HAND_WRITTEN || OPEN_TASK_DAYS.includes(id) || (!leap && !isAfterToday(month, day) && rand() < 0.86);
	const has2024 = leap || id === "12-11" || rand() < 0.2;
	const has2025 = !leap && (id === "12-11" || rand() < 0.35 || (!has2024 && !write2026 && id !== EMPTY_2026));
	const sections = [];
	if (write2026) sections.push(section(2026, month, day, HAND_WRITTEN[id] ?? dayLines(2026, month, day)));
	if (id === EMPTY_2026) sections.push(section(2026, month, day, []));
	if (has2025) sections.push(section(2025, month, day, dayLines(2025, month, day)));
	if (has2024) sections.push(section(2024, month, day, dayLines(2024, month, day)));
	return `${sections.join("\n\n")}\n`;
}

const MONTH_TOP = {
	January: ["Started the morning run again", "Cleared the garage", "Planned the year with Sam"],
	February: ["Tet with the whole family", "Fixed the sleep schedule", "Finished the book club book"],
	March: ["Ran a 5k without stopping", "Painted the hallway", "Saved the first month of the new budget"],
	April: ["Trip to Da Nang", "Learned three new songs on guitar", "Dentist done"],
	May: ["Got the promotion", "Herbs on the balcony", "Cycled to work all month"],
	June: ["Summer plans booked", "Read four books", "No screens after ten"],
	July: ["Family week at the beach", "Ran my first 10k", "Backed up all the photos"],
	August: ["Cabin weekend", "Cooked every dinner for two weeks", "Finished the first draft"],
	September: ["Back to a steady routine", "Signed the lease for the new flat", "Sorted the paperwork"],
	October: ["Moved into the new flat", "Cabin weekend in the fog", "Learned how to make bread"],
	November: ["Savings review done", "Hosted the neighbors", "Ten weeks of stretching"],
	December: ["Shipped the Forever Notes build"],
};
const MONTH_TOP_2025 = ["Walk every morning", "Call Mom every Sunday", "Cut the spending on takeaway"];

const list = (items) => items.map((i) => `- ${i}`).join("\n");
const monthFile = (name) => `# 2026\n\nTop three:\n${list(MONTH_TOP[name])}\n\n# 2025\n\nTop three:\n${list(MONTH_TOP_2025)}\n`;

const QUARTERS = {
	Q1: { goals: ["Run three times a week", "Clear the garage"], review: ["Ran a 5k without stopping", "Painted the hallway"] },
	Q2: { goals: ["Get the promotion", "Plan the summer"], review: ["Got the promotion", "Summer plans booked"] },
	Q3: { goals: ["Finish the first draft", "Find a new flat"], review: ["Finished the first draft", "Signed the lease for the new flat"] },
	Q4: { goals: ["Move house", "Ship the journal plugin"], review: [] },
};
const quarterFile = (name) => {
	const { goals, review } = QUARTERS[name];
	return `# 2026\n\n#### Goals\n${list(goals)}\n\n#### Review${review.length ? `\n${list(review)}` : ""}\n\n# 2025\n\n#### Goals\n- Walk every morning\n\n#### Review\n- Walked most mornings\n`;
};

const YEARS = `# 2026\n\n- Moved into the new flat\n- Got the promotion\n- Ran my first 10k\n\n# 2025\n\n- Walked most mornings\n- Learned to cook\n\n# 2024\n\n- Started writing every day\n`;

const HOME = `# ✱ Home\n\nThe journal: [[✱ Years]]\n\n${HUBS.map((h) => `- [[${h}]]`).join("\n")}\n`;

const HUB_TEXT = {
	"✱ Family & Friends": "The people I want to keep close.",
	"✱ Health": "Sleep, running, food and the dentist.",
	"✱ Career": "Work I am proud of and what comes next.",
	"✱ Money": "The budget, savings and bills.",
	"✱ Personal Growth": "Books, habits and what I am learning.",
	"✱ House": "The flat: repairs, paint and plants.",
	"✱ Hobbies": "Guitar, cycling and baking.",
};

// Start from nothing, so a removed day never lingers.
rmSync(out, { recursive: true, force: true });
const write = (path, text) => {
	mkdirSync(dirname(join(out, path)), { recursive: true });
	writeFileSync(join(out, path), text);
};

let days = 0;
for (let month = 1; month <= 12; month++) {
	for (let day = 1; day <= DAYS_IN_MONTH[month - 1]; day++) {
		const text = dayFile(month, day);
		if (text === undefined) continue;
		write(`Daily/${key(month, day)}.md`, text);
		days++;
	}
}
for (const name of MONTHS) write(`✱ ${name}.md`, monthFile(name));
for (const name of Object.keys(QUARTERS)) write(`✱ ${name}.md`, quarterFile(name));
write("✱ Years.md", YEARS);
write("✱ Home.md", HOME);
for (const hub of HUBS) write(`${hub}.md`, `# ${hub.slice(2)}\n\n#hub\n\n${HUB_TEXT[hub]}\n`);
write(".obsidian/daily-notes.json", `${JSON.stringify({ folder: "Daily", format: "MM-DD" }, null, 2)}\n`);

console.log(`Wrote ${out}: ${days} day files (${MISSING.length} of the 366 days have no file).`);
