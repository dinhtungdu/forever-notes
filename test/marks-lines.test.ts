import { describe, expect, it } from "vitest";
import { glyphOf, renderedGlyph } from "../src/features/marks/lines.ts";

describe("glyphOf", () => {
	it("finds the stored characters an event or important mark replaces", () => {
		expect(glyphOf("- ○ Dinner")).toEqual({ mark: "event", markerFrom: 0, from: 2, to: 4 });
		expect(glyphOf("    - ✱ Ship it")).toEqual({ mark: "important", markerFrom: 4, from: 6, to: 8 });
		expect(glyphOf("\t* ○  two spaces")).toEqual({ mark: "event", markerFrom: 1, from: 3, to: 6 });
	});

	it("takes a lone ✱, as the core does", () => {
		expect(glyphOf("- ✱")).toEqual({ mark: "important", markerFrom: 0, from: 2, to: 3 });
	});

	it("leaves tasks, notes, numbered lines and plain text alone", () => {
		for (const line of ["- [ ] Task", "- [x] Done", "- Note", "1. ○ Numbered", "○ no list", "Text - ○ inside", ""]) expect(glyphOf(line)).toBeUndefined();
	});
});

describe("renderedGlyph", () => {
	it("reads the glyph at the start of a rendered item's text", () => {
		expect(renderedGlyph("○ Dinner")).toEqual({ mark: "event", length: 2 });
		expect(renderedGlyph("✱ Shipped")).toEqual({ mark: "important", length: 2 });
		expect(renderedGlyph("✱")).toEqual({ mark: "important", length: 1 });
	});

	it("ignores text that only mentions a glyph", () => {
		for (const text of ["Dinner ○ later", "○Dinner", "✱Health", "Back up"]) expect(renderedGlyph(text)).toBeUndefined();
	});
});
