// Reading view: the same marks on the rendered list items. An event or important item gets a class that CSS draws in the
// bullet's place, and its stored `○ ` or `✱ ` moves into a hidden span. A task keeps Obsidian's checkbox, which CSS restyles.
import type { MarkdownPostProcessor } from "obsidian";
import { renderedGlyph } from "./lines.ts";

/** The first text of a list item: after the bullet, and before any nested list. Looks into the paragraph of a loose item. */
function firstText(item: Element): Text | undefined {
	for (const node of Array.from(item.childNodes)) {
		if (node instanceof Text) {
			if (node.data !== "") return node;
		} else if (node instanceof HTMLParagraphElement) {
			return firstText(node);
		} else if (!(node instanceof HTMLElement && node.hasClass("list-bullet"))) {
			return undefined;
		}
	}
	return undefined;
}

export const readingMarks: MarkdownPostProcessor = (el) => {
	for (const item of Array.from(el.querySelectorAll("li:not(.task-list-item)"))) {
		const text = firstText(item);
		const glyph = text && renderedGlyph(text.data);
		if (!text || !glyph || item.hasClass("fn-mark-event") || item.hasClass("fn-mark-important")) continue;
		const stored = createSpan({ cls: "fn-mark-glyph", text: text.data.slice(0, glyph.length) });
		text.data = text.data.slice(glyph.length);
		text.before(stored);
		item.addClass(`fn-mark-${glyph.mark}`);
	}
};
