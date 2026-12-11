// Ports of the journal place cases in Markup's ForeverNotesTests.swift, plus the cases a wrong port would get wrong.
import { expect, test } from "vitest";
import { childAround, dayDate, placeFromName, placeFromPath, placeName, placeNext, placePath, placePrevious, placeTitle, placeTrail, placeParent, type Place } from "../src/core/place.ts";

const day = (month: number, d: number): Place => ({ kind: "day", month, day: d });
const month = (n: number): Place => ({ kind: "month", month: n });
const quarter = (n: number): Place => ({ kind: "quarter", quarter: n });
const home: Place = { kind: "home" };
const years: Place = { kind: "years" };

test("journal places come from file names only", () => {
	expect(placeFromPath("✱ December.md")).toEqual(month(12));
	expect(placeFromPath("/✱ Q4.md")).toEqual(quarter(4));
	expect(placeFromPath("✱ Years.md")).toEqual(years);
	expect(placeFromPath("Daily/02-29.md")).toEqual(day(2, 29));
	// Hubs share the ✱; other folders and impossible days are not journal places.
	for (const path of ["✱ Coffee.md", "✱ Q5.md", "December.md", "Projects/✱ December.md", "Daily/02-30.md", "Daily/13-01.md", "Daily/1-02.md", "Daily/12-02.txt"]) {
		expect(placeFromPath(path), path).toBeUndefined();
	}
	for (const place of [home, years, quarter(2), month(4), day(7, 4)]) expect(placeFromPath(placePath(place))).toEqual(place);
});

test("places by name", () => {
	expect(placeFromName("December")).toEqual(month(12));
	expect(placeFromName("✱ december.md")).toEqual(month(12));
	expect(placeFromName("q4")).toEqual(quarter(4));
	expect(placeFromName("Years")).toEqual(years);
	expect(placeFromName("12-02")).toEqual(day(12, 2));
	expect(placeFromName("2025-12-02")).toEqual(day(12, 2));
	expect(placeFromName("Daily/02-29.md")).toEqual(day(2, 29));
	expect(placeFromName("13-01")).toBeUndefined();
	expect(placeFromName("Launch")).toBeUndefined();
});

test("titles and names", () => {
	expect([home, years, quarter(4), month(12), day(12, 2)].map(placeTitle)).toEqual(["✱ Home", "Years", "Q4", "December", "2"]);
	expect([home, month(12), day(12, 2)].map(placeName)).toEqual(["✱ Home", "✱ December", "December 2"]);
	expect(placePath(day(3, 5))).toBe("Daily/03-05.md");
});

test("the trail zooms out through month, quarter and Years", () => {
	expect(placeTrail(day(4, 6))).toEqual([home, years, quarter(2), month(4), day(4, 6)]);
	expect(placeParent(month(3))).toEqual(quarter(1));
	expect(placeParent(month(10))).toEqual(quarter(4));
	expect(placeTrail(home)).toEqual([home]);
});

test("steps go round the year, and February has 29 days", () => {
	expect(placeNext(day(12, 31))).toEqual(day(1, 1));
	expect(placePrevious(day(1, 1))).toEqual(day(12, 31));
	expect(placeNext(day(2, 28))).toEqual(day(2, 29));
	expect(placeNext(day(2, 29))).toEqual(day(3, 1));
	expect(placePrevious(day(3, 1))).toEqual(day(2, 29));
	expect(placeNext(day(4, 30))).toEqual(day(5, 1));
	expect(placeNext(month(12))).toEqual(month(1));
	expect(placePrevious(month(1))).toEqual(month(12));
	expect(placePrevious(quarter(1))).toEqual(quarter(4));
	expect(placeNext(quarter(4))).toEqual(quarter(1));
	expect(placeNext(years)).toBeUndefined();
	expect(placePrevious(home)).toBeUndefined();
});

test("zooming in opens the place that holds today", () => {
	const today = new Date(2026, 11, 2);
	expect(childAround(years, today)).toEqual(quarter(4));
	expect(childAround(quarter(4), today)).toEqual(month(12));
	expect(childAround(quarter(2), today)).toEqual(month(4)); // another quarter opens its first month
	expect(childAround(month(12), today)).toEqual(day(12, 2));
	expect(childAround(month(6), today)).toEqual(day(6, 1));
	expect(childAround(home, today)).toEqual(years);
	expect(childAround(day(12, 2), today)).toBeUndefined();
});

test("February 29 has a date only in leap years", () => {
	expect(dayDate({ kind: "day", month: 2, day: 29 }, 2024)?.getDate()).toBe(29);
	expect(dayDate({ kind: "day", month: 2, day: 29 }, 2026)).toBeUndefined();
});
