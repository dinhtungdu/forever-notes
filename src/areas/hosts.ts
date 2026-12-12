// Draws the areas that are plain page elements: the `bar` at the top of every Markdown note's view, and the `above` and `below`
// blocks of a journal note's reading view. (Live preview draws `above` and `below` inside the editor: see live-preview.ts.)
//
// - bar: the first child of the view's content, so it never scrolls. CSS turns the content into a column (`fn-has-bar`).
//   On a phone it sits in Obsidian's floating header row instead, between the header's left and right buttons.
//   The content also gets `fn-kind-<kind>`, such as `fn-kind-day` or `fn-kind-plain`, so a feature can style one kind of note.
// - reading view: Obsidian renders a note as sections inside `.markdown-preview-sizer`, between `.mod-header` and
//   `.mod-footer`. `above` goes between the header and the first section, `below` between the last section and the footer,
//   so both scroll with the note. Obsidian builds and rebuilds that list itself, so a MutationObserver puts them back.
import { MarkdownView, Platform, type TFile } from "obsidian";
import { dayOf, placePath } from "../core/index.ts";
import { noteKind } from "../core/kind.ts";
import type ForeverNotesPlugin from "../main.ts";
import { areaKind } from "./registry.ts";
import type { Mount } from "./types.ts";

interface Reading {
	sizer: HTMLElement;
	above: HTMLElement;
	below: HTMLElement;
	mounts: Mount[];
	observer: MutationObserver;
}

interface Hosted {
	path: string;
	bar?: { el: HTMLElement; mount: Mount };
	reading?: Reading;
}

export class AreaHosts {
	private readonly hosted = new Map<MarkdownView, Hosted>();

	constructor(private readonly plugin: ForeverNotesPlugin) {}

	start(): void {
		const { workspace, vault } = this.plugin.app;
		const sync = () => this.sync();
		this.plugin.registerEvent(workspace.on("layout-change", sync));
		this.plugin.registerEvent(workspace.on("file-open", sync));
		this.plugin.registerEvent(workspace.on("active-leaf-change", sync));
		this.plugin.registerEvent(
			vault.on("rename", () => {
				sync();
				// Live preview redraws its areas only on an editor transaction, and a rename sends none. `cm` is Obsidian's
				// internal CodeMirror view (not in the public typings), hence the `?.`.
				for (const leaf of workspace.getLeavesOfType("markdown")) (leaf.view as { editor?: { cm?: { dispatch(spec: object): void } } }).editor?.cm?.dispatch({});
			}),
		);
		workspace.onLayoutReady(sync);
		// Past midnight another note is today: draw every area again, so today's panels move off yesterday's note.
		const today = () => placePath(dayOf(this.plugin.clock.now()));
		let shown = today();
		this.plugin.registerInterval(
			window.setInterval(() => {
				if (today() === shown) return;
				shown = today();
				this.plugin.areas.refresh();
			}, 60_000),
		);
		this.plugin.register(() => {
			for (const view of [...this.hosted.keys()]) this.release(view);
		});
	}

	/** Makes every open Markdown note show its bar, every journal note its other areas too, and every other view none. */
	sync(): void {
		const open = new Set<MarkdownView>();
		for (const leaf of this.plugin.app.workspace.getLeavesOfType("markdown")) {
			const view = leaf.view;
			if (!(view instanceof MarkdownView)) continue;
			open.add(view);
			const file = view.file;
			if (!file) this.release(view);
			else this.ensure(view, file);
		}
		for (const view of [...this.hosted.keys()]) if (!open.has(view)) this.release(view);
	}

	private ensure(view: MarkdownView, file: TFile): void {
		let hosted = this.hosted.get(view);
		if (hosted && hosted.path !== file.path) {
			this.release(view);
			hosted = undefined;
		}
		if (!hosted) this.hosted.set(view, (hosted = { path: file.path }));

		if (!hosted.bar) {
			const el = createDiv({ cls: "fn-bar fn-area fn-area-bar" });
			hosted.bar = { el, mount: this.plugin.areas.mount("bar", el, file) };
		}
		// On a phone, Obsidian's view header is a row of buttons floating over the note. The bar joins that row, between them.
		const header = Platform.isPhone ? view.containerEl.querySelector<HTMLElement>(":scope > .view-header") : null;
		const actions = header?.querySelector(":scope > .view-actions") ?? null;
		if (header && (hosted.bar.el.parentElement !== header || hosted.bar.el.nextElementSibling !== actions)) header.insertBefore(hosted.bar.el, actions);
		else if (!header && view.contentEl.firstElementChild !== hosted.bar.el) view.contentEl.prepend(hosted.bar.el);
		hosted.bar.el.toggleClass("mod-raised", !!header);
		view.contentEl.addClass("fn-has-bar", `fn-kind-${areaKind(file.path)}`);

		// Only journal notes have `above` and `below`.
		const sizer = noteKind(file.path) && view.getMode() === "preview" ? view.contentEl.querySelector<HTMLElement>(".markdown-reading-view .markdown-preview-sizer") : null;
		if (hosted.reading && hosted.reading.sizer !== sizer) this.releaseReading(hosted);
		if (sizer && !hosted.reading) hosted.reading = this.mountReading(sizer, file);
		if (hosted.reading) this.place(hosted.reading);
	}

	private mountReading(sizer: HTMLElement, file: TFile): Reading {
		const above = createDiv({ cls: "fn-area fn-area-above" });
		const below = createDiv({ cls: "fn-area fn-area-below" });
		const mounts = [this.plugin.areas.mount("above", above, file), this.plugin.areas.mount("below", below, file)];
		const reading: Reading = { sizer, above, below, mounts, observer: new MutationObserver(() => this.place(reading)) };
		reading.observer.observe(sizer, { childList: true });
		return reading;
	}

	/** Puts `above` right after the header and `below` right before the footer. Does nothing when they are already there. */
	private place({ sizer, above, below }: Reading): void {
		const header = sizer.querySelector(":scope > .mod-header") ?? sizer.querySelector(":scope > .markdown-preview-pusher");
		const footer = sizer.querySelector(":scope > .mod-footer");
		if (header && above.previousElementSibling !== header) header.after(above);
		else if (!header && sizer.firstElementChild !== above) sizer.prepend(above);
		if (footer && below.nextElementSibling !== footer) footer.before(below);
		else if (!footer && sizer.lastElementChild !== below) sizer.append(below);
	}

	private releaseReading(hosted: Hosted): void {
		const reading = hosted.reading;
		if (!reading) return;
		reading.observer.disconnect();
		for (const mount of reading.mounts) mount.destroy();
		reading.above.remove();
		reading.below.remove();
		hosted.reading = undefined;
	}

	private release(view: MarkdownView): void {
		const hosted = this.hosted.get(view);
		if (!hosted) return;
		this.releaseReading(hosted);
		hosted.bar?.mount.destroy();
		hosted.bar?.el.remove();
		view.contentEl.removeClass("fn-has-bar", `fn-kind-${areaKind(hosted.path)}`);
		this.hosted.delete(view);
	}
}
