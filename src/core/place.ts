// Where a note sits in the Forever Notes journal, read from its path alone. A port of Markup's `JournalPlace.swift`.
// The journal is `✱ Home.md`, `✱ Years.md`, `✱ Q1.md` to `✱ Q4.md` and `✱ January.md` to `✱ December.md` at the vault
// root, and the day files `Daily/MM-DD.md`. Notes never hold this navigation: the plugin draws it.
import { charCount, swiftInt, trimSpaces } from "./text.ts";

export type Place =
	| { readonly kind: "home" }
	| { readonly kind: "years" }
	| { readonly kind: "quarter"; readonly quarter: number }
	| { readonly kind: "month"; readonly month: number }
	| { readonly kind: "day"; readonly month: number; readonly day: number };

export type DayPlace = Extract<Place, { kind: "day" }>;

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
/** Day files cover a leap year, so February has 29. */
export const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

const HOME: Place = { kind: "home" };
const YEARS: Place = { kind: "years" };
const quarter = (n: number): Place => ({ kind: "quarter", quarter: n });
const month = (n: number): Place => ({ kind: "month", month: n });
const day = (m: number, d: number): DayPlace => ({ kind: "day", month: m, day: d });
const monthName = (m: number): string => MONTH_NAMES[m - 1] ?? "";
const daysIn = (m: number): number => DAYS_IN_MONTH[m - 1] ?? 0;
const pad = (n: number): string => String(n).padStart(2, "0");

/** The place of a vault path such as `✱ December.md` or `Daily/12-02.md`. Undefined for other notes. */
export function placeFromPath(path: string): Place | undefined {
	if (path.startsWith("/")) path = path.slice(1);
	const slash = path.lastIndexOf("/");
	const dot = path.lastIndexOf(".");
	if (dot <= slash + 1 || path.slice(dot + 1).toLowerCase() !== "md") return undefined;
	const stem = path.slice(0, dot);
	if (stem.startsWith("Daily/")) {
		const parts = stem.slice("Daily/".length).split("-");
		if (parts.length !== 2 || !parts.every((part) => charCount(part) === 2)) return undefined;
		const m = swiftInt(parts[0]!);
		const d = swiftInt(parts[1]!);
		if (m === undefined || d === undefined || m < 1 || m > 12 || d < 1 || d > daysIn(m)) return undefined;
		return day(m, d);
	}
	if (stem.includes("/") || !stem.startsWith("✱ ")) return undefined;
	const name = stem.slice(2);
	if (name === "Home") return HOME;
	if (name === "Years") return YEARS;
	if (charCount(name) === 2 && name.startsWith("Q")) {
		const n = swiftInt(name.slice(1));
		if (n !== undefined && n >= 1 && n <= 4) return quarter(n);
	}
	const index = MONTH_NAMES.indexOf(name as (typeof MONTH_NAMES)[number]);
	return index >= 0 ? month(index + 1) : undefined;
}

/**
 * A place as a person names it: `December`, `✱ December`, `q4`, `Years`, `Home`, `12-02`, `2026-12-02` or
 * `Daily/12-02.md`. Undefined for anything else.
 */
export function placeFromName(input: string): Place | undefined {
	let name = trimSpaces(input);
	if (name.startsWith("✱")) name = trimSpaces(name.slice(1));
	if (name.toLowerCase().endsWith(".md")) name = name.slice(0, -3);
	if (name.startsWith("Daily/")) name = name.slice("Daily/".length);
	if (/^\d{4}-\d{2}-\d{2}$/.test(name)) name = name.slice(5);
	if (/^\d{2}-\d{2}$/.test(name)) return placeFromPath(`Daily/${name}.md`);
	const chars = [...name];
	const titled = (chars[0] ?? "").toUpperCase() + chars.slice(1).join("").toLowerCase();
	return placeFromPath(`✱ ${chars.length === 2 ? name.toUpperCase() : titled}.md`);
}

/** The vault path of the place's note. */
export function placePath(place: Place): string {
	switch (place.kind) {
		case "home":
			return "✱ Home.md";
		case "years":
			return "✱ Years.md";
		case "quarter":
			return `✱ Q${place.quarter}.md`;
		case "month":
			return `✱ ${monthName(place.month)}.md`;
		case "day":
			return `Daily/${pad(place.month)}-${pad(place.day)}.md`;
	}
}

/** The short label in a trail of places: `✱ Home`, `Years`, `Q4`, `December`, `2`. */
export function placeTitle(place: Place): string {
	switch (place.kind) {
		case "home":
			return "✱ Home";
		case "years":
			return "Years";
		case "quarter":
			return `Q${place.quarter}`;
		case "month":
			return monthName(place.month);
		case "day":
			return String(place.day);
	}
}

/** The label that names the place on its own: `✱ December`, `December 2`. */
export function placeName(place: Place): string {
	return place.kind === "day" ? `${monthName(place.month)} ${place.day}` : placePath(place).slice(0, -".md".length);
}

/** True when both are the same place. */
export function samePlace(a: Place, b: Place): boolean {
	return placePath(a) === placePath(b);
}

/** One step further out: a day's month, a month's quarter, a quarter's Years, Years' Home. Undefined for Home. */
export function placeParent(place: Place): Place | undefined {
	switch (place.kind) {
		case "home":
			return undefined;
		case "years":
			return HOME;
		case "quarter":
			return YEARS;
		case "month":
			return quarter(Math.floor((place.month - 1) / 3) + 1);
		case "day":
			return month(place.month);
	}
}

/** The places from Home out to this one, Home first. */
export function placeTrail(place: Place): Place[] {
	const trail = [place];
	for (let parent = placeParent(place); parent; parent = placeParent(parent)) trail.unshift(parent);
	return trail;
}

/** One step further in: Home's Years, Years' quarters, a quarter's months. Undefined for months, whose days depend on the year, and days. */
export function placeChildren(place: Place): Place[] | undefined {
	switch (place.kind) {
		case "home":
			return [YEARS];
		case "years":
			return [1, 2, 3, 4].map(quarter);
		case "quarter":
			return [1, 2, 3].map((n) => month((place.quarter - 1) * 3 + n));
		case "month":
		case "day":
			return undefined;
	}
}

/** The day of `date` in local time, ignoring its year. */
export function dayOf(date: Date): DayPlace {
	return day(date.getMonth() + 1, date.getDate());
}

/** The date of a day in `year`, at local midnight. Undefined for February 29 outside leap years. */
export function dayDate(place: DayPlace, year: number): Date | undefined {
	const date = new Date(year, place.month - 1, place.day);
	date.setFullYear(year); // Years below 100 would otherwise mean 19xx.
	return date.getMonth() === place.month - 1 && date.getDate() === place.day ? date : undefined;
}

/**
 * The place one step further in that holds `date`, or the first one when none does: zooming in on December in
 * December opens today, in June it opens December 1. Undefined for a day.
 */
export function childAround(place: Place, date: Date): Place | undefined {
	const today = dayOf(date);
	switch (place.kind) {
		case "day":
			return undefined;
		case "month":
			return day(place.month, place.month === today.month ? today.day : 1);
		default: {
			const children = placeChildren(place) ?? [];
			const trail = placeTrail(today);
			return children.find((child) => trail.some((step) => samePlace(step, child))) ?? children[0];
		}
	}
}

/** The place after this one, going round the year: January after December, Q1 after Q4. Undefined for Home and Years. */
export function placeNext(place: Place): Place | undefined {
	return step(place, 1);
}

/** The place before this one, going round the year. Undefined for Home and Years. */
export function placePrevious(place: Place): Place | undefined {
	return step(place, -1);
}

function step(place: Place, by: 1 | -1): Place | undefined {
	switch (place.kind) {
		case "home":
		case "years":
			return undefined;
		case "quarter":
			return quarter(((place.quarter - 1 + by + 4) % 4) + 1);
		case "month":
			return month(((place.month - 1 + by + 12) % 12) + 1);
		case "day": {
			let m = place.month;
			let d = place.day + by;
			if (d < 1) {
				m = m === 1 ? 12 : m - 1;
				d = daysIn(m);
			} else if (d > daysIn(m)) {
				m = m === 12 ? 1 : m + 1;
				d = 1;
			}
			return day(m, d);
		}
	}
}
