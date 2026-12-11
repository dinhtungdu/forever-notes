// The small rules behind the month, quarter and Years panels.
import { expect, test } from "vitest";
import { monthSummary, yearsCount } from "../src/features/period/model.ts";

test("the month line says so far only for the month we are in", () => {
	expect(monthSummary(10, 2026, "current")).toBe("10 days written in 2026 so far");
	expect(monthSummary(1, 2026, "current")).toBe("1 day written in 2026 so far");
	expect(monthSummary(26, 2026, "past")).toBe("26 days written");
	expect(monthSummary(0, 2026, "past")).toBe("No days written");
	expect(monthSummary(0, 2026, "future")).toBe("Nothing written yet");
	expect(yearsCount(78)).toBe("78 days written");
});
