import { expect, test } from "vitest";
import { noteKind } from "../src/core/kind.ts";

test("journal notes are told apart by their path", () => {
	expect(noteKind("Daily/12-11.md")).toBe("day");
	expect(noteKind("Daily/02-29.md")).toBe("day");
	expect(noteKind("✱ December.md")).toBe("month");
	expect(noteKind("✱ Q4.md")).toBe("quarter");
	expect(noteKind("✱ Years.md")).toBe("years");
	expect(noteKind("✱ Home.md")).toBe("home");
});

test("other notes are not journal notes", () => {
	expect(noteKind("Daily/02-30.md")).toBeUndefined();
	expect(noteKind("Daily/13-01.md")).toBeUndefined();
	expect(noteKind("Daily/12-1.md")).toBeUndefined();
	expect(noteKind("Other/Daily/12-11.md")).toBeUndefined();
	expect(noteKind("✱ Q5.md")).toBeUndefined();
	expect(noteKind("✱ Health.md")).toBeUndefined();
	expect(noteKind("Folder/✱ Home.md")).toBeUndefined();
});
