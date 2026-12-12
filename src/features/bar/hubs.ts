// Which hub a plain note's bar names, read from the metadata cache only: no file is read. The rules are in core/hubs.ts.
// The hub tree is worked out once, on first use, and again only after a ✱ note changes or a file is added, removed or
// renamed. Finding a note's hub then looks only at that note and the hubs.
import { getAllTags, getLinkpath, type CachedMetadata, type TFile } from "obsidian";
import { hubTree, isHub, noteHub, placePath, type HubTree } from "../../core/index.ts";
import type ForeverNotesPlugin from "../../main.ts";

/** A note's tags, lowercase and without `#`, as Markup reads them. */
const tagsOf = (cache: CachedMetadata | null): string[] => [...new Set((cache ? (getAllTags(cache) ?? []) : []).map((tag) => tag.slice(1).toLowerCase()))];

export class Hubs {
	private tree?: HubTree;
	/** Called with the note whose own links or tags changed, or with nothing when any note's hub may have changed. */
	private readonly listeners = new Set<(file?: TFile) => void>();

	constructor(private readonly plugin: ForeverNotesPlugin) {
		const { vault, metadataCache, workspace } = plugin.app;
		const reset = () => {
			this.tree = undefined;
			this.emit();
		};
		// Inside onLayoutReady: Obsidian sends a `create` for every file while it loads the vault.
		workspace.onLayoutReady(() => {
			// A ✱ note is ✱ Home, a hub, or a note that may become one. Any other note changes only its own bar.
			plugin.registerEvent(metadataCache.on("changed", (file) => (file.basename.startsWith("✱") ? reset() : this.emit(file))));
			// A file that comes, goes or is renamed can change where a link points.
			plugin.registerEvent(vault.on("create", reset));
			plugin.registerEvent(vault.on("delete", reset));
			plugin.registerEvent(vault.on("rename", reset));
			// Once, when the cache has every note: before that a hub's tags may be missing.
			const ref = metadataCache.on("resolved", () => {
				metadataCache.offref(ref);
				reset();
			});
			plugin.registerEvent(ref);
		});
	}

	/** Calls `listener` when a note's hub may have changed. Returns a function that stops it. */
	onChange(listener: (file?: TFile) => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	/** The hub `file`'s bar names, or undefined for ✱ Home. */
	hubOf(file: TFile): TFile | undefined {
		const cache = this.plugin.app.metadataCache.getFileCache(file);
		const path = noteHub((this.tree ??= this.build()), { path: file.path, tags: tagsOf(cache), links: this.linksOf(file, cache) });
		return (path && this.plugin.app.vault.getFileByPath(path)) || undefined;
	}

	private emit(file?: TFile): void {
		for (const listener of this.listeners) listener(file);
	}

	/** The notes `file` links, in the order it links them. */
	private linksOf(file: TFile, cache: CachedMetadata | null): string[] {
		const found: string[] = [];
		for (const link of cache?.links ?? []) {
			const path = this.plugin.app.metadataCache.getFirstLinkpathDest(getLinkpath(link.link), file.path)?.path;
			if (path) found.push(path);
		}
		return found;
	}

	private build(): HubTree {
		const { vault, metadataCache } = this.plugin.app;
		const hubs = [];
		for (const file of vault.getMarkdownFiles()) {
			if (!file.basename.startsWith("✱")) continue;
			const cache = metadataCache.getFileCache(file);
			const tags = tagsOf(cache);
			if (isHub(file.path, file.basename, tags)) hubs.push({ path: file.path, title: file.basename, gathers: tags.filter((tag) => tag !== "hub"), links: this.linksOf(file, cache) });
		}
		const home = vault.getFileByPath(placePath({ kind: "home" }));
		return hubTree(hubs, home ? this.linksOf(home, metadataCache.getFileCache(home)) : []);
	}
}
