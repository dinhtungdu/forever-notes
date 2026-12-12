// The hub rules: Markup's hub tree case from ForeverNotesTests.swift, and which hub a plain note's bar names.
import { expect, test } from "vitest";
import { hubTree, isHub, noteHub, type Hub } from "../src/core/hubs.ts";

const hub = (title: string, links: string[] = [], gathers: string[] = []): Hub => ({ path: `${title}.md`, title, gathers, links: links.map((l) => `${l}.md`) });
const home = (...titles: string[]) => titles.map((t) => `${t}.md`);

test("a hub needs ✱, the tag hub, and to be outside the journal", () => {
	expect(isHub("✱ Career.md", "✱ Career", ["hub", "career"])).toBe(true);
	expect(isHub("Notes/✱ Career.md", "✱ Career", ["hub"])).toBe(true);
	expect(isHub("✱ Coffee.md", "✱ Coffee", [])).toBe(false);
	expect(isHub("Coffee.md", "Coffee", ["hub"])).toBe(false);
	expect(isHub("✱ December.md", "✱ December", ["hub"])).toBe(false);
	expect(isHub("✱ Home.md", "✱ Home", ["hub"])).toBe(false);
});

// Markup's testHubsFollowHomeOrderNestSubHubsAndReorderOnlyHomesHubLines, before any reorder.
const markup = hubTree(
	[
		hub("✱ Finance"),
		hub("✱ Health", ["✱ Yoga"]),
		// Career links Yoga too, but Home lists Health first, so Yoga goes under Health.
		hub("✱ Career", ["✱ Mentors", "✱ Yoga", "✱ Books"]),
		hub("✱ Yoga"),
		hub("✱ Mentors"),
		hub("✱ Books", ["✱ Shelf"]),
		hub("✱ Shelf"),
		hub("✱ Bikes"),
		hub("✱ Apple"),
	],
	home("✱ Years", "✱ Health", "✱ Career", "✱ Finance"),
);

test("hubs follow Home's order, then the rest by title, and sub-hubs sit under their main hub", () => {
	expect(markup.hubs.map((h) => h.title)).toEqual(["✱ Health", "✱ Career", "✱ Finance", "✱ Apple", "✱ Bikes", "✱ Books", "✱ Mentors", "✱ Shelf", "✱ Yoga"]);
	expect(Object.fromEntries(markup.parent)).toEqual({
		"✱ Yoga.md": "✱ Health.md",
		"✱ Mentors.md": "✱ Career.md",
		"✱ Books.md": "✱ Career.md",
		// A sub-hub's own sub-hub joins the same main hub.
		"✱ Shelf.md": "✱ Career.md",
	});
});

test("titles sort by number and ignore case", () => {
	const tree = hubTree([hub("✱ b10"), hub("✱ B2"), hub("✱ a")], []);
	expect(tree.hubs.map((h) => h.title)).toEqual(["✱ a", "✱ B2", "✱ b10"]);
});

test("hubs that only link each other stay main hubs", () => {
	const tree = hubTree([hub("✱ A", ["✱ B"]), hub("✱ B", ["✱ A"])], []);
	expect(tree.parent.size).toBe(0);
});

test("a hub's bar names its main hub, or Home", () => {
	expect(noteHub(markup, { path: "✱ Shelf.md", tags: ["hub"], links: [] })).toBe("✱ Career.md");
	expect(noteHub(markup, { path: "✱ Yoga.md", tags: ["hub"], links: [] })).toBe("✱ Health.md");
	// Health is linked from Home. Linking Career does not make it Health's parent.
	expect(noteHub(markup, { path: "✱ Health.md", tags: ["hub"], links: ["✱ Career.md"] })).toBeUndefined();
	expect(noteHub(markup, { path: "✱ Apple.md", tags: ["hub"], links: [] })).toBeUndefined();
});

test("a plain note names the first of its hubs in Home's order", () => {
	const tree = hubTree(
		[hub("✱ House", ["Projects/Kitchen"]), hub("✱ Health", [], ["health"]), hub("✱ Money"), hub("✱ Aardvark", ["Projects/Kitchen"])],
		home("✱ Health", "✱ Money", "✱ House"),
	);
	const kitchen = (tags: string[], links: string[]) => noteHub(tree, { path: "Projects/Kitchen.md", tags, links });
	// House links the note; Money is linked by it and comes first in Home's order.
	expect(kitchen([], ["✱ Money.md"])).toBe("✱ Money.md");
	expect(kitchen([], [])).toBe("✱ House.md");
	// A nested tag counts; a tag that only starts with the same letters does not.
	expect(kitchen(["health/sleep"], [])).toBe("✱ Health.md");
	expect(kitchen(["healthy"], [])).toBe("✱ House.md");
	// A hub Home does not link comes after the ones it does, even with an earlier title.
	expect(noteHub(tree, { path: "Other.md", tags: [], links: ["✱ Aardvark.md"] })).toBe("✱ Aardvark.md");
	expect(noteHub(tree, { path: "Other.md", tags: ["project"], links: ["Elsewhere.md"] })).toBeUndefined();
});
