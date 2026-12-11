import { expect, test } from "vitest";
import { Clock } from "../src/clock.ts";

test("a set clock stays on its time, and an unset clock follows the real one", () => {
	const clock = new Clock();
	const before = Date.now();
	expect(clock.now().getTime()).toBeGreaterThanOrEqual(before);

	clock.set("2026-12-11T12:00:00");
	expect(clock.now().getFullYear()).toBe(2026);
	expect(clock.now().getDay()).toBe(5); // Friday
	expect(clock.now().getTime()).toBe(clock.now().getTime());

	clock.set();
	expect(clock.now().getFullYear()).toBeGreaterThanOrEqual(new Date().getFullYear());
});

test("changing the date `now` returns does not change the clock", () => {
	const clock = new Clock();
	clock.set("2026-12-11T12:00:00");
	clock.now().setFullYear(1999);
	expect(clock.now().getFullYear()).toBe(2026);
});
