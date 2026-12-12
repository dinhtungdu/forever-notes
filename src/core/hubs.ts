// Hubs, as Markup has them (`LinkedHere.swift` `isHub` and `gatheredTags`, `Hubs.swift` `tree`). A hub gathers the notes
// on one topic: a note that is not part of the journal, whose title starts with ✱ and that carries `#hub`. ✱ Home lists the
// hubs. A hub Home does not link but another hub does is a sub-hub, under the first hub that links it.
// The bar of a plain note names one hub: the one the note belongs to, or its parent for a hub.
import { placeFromPath } from "./place.ts";

/** A hub, as the rules need it. Paths are vault paths, tags are lowercase without `#`. */
export interface Hub {
	path: string;
	/** The file name without `.md`, such as `✱ Health`. */
	title: string;
	/** Its tags other than `hub`: a note carrying one of them, or a tag nested under one, belongs to the hub. */
	gathers: readonly string[];
	/** The notes it links, in the order it links them. */
	links: readonly string[];
}

/** The hubs in ✱ Home's order, and the main hub each sub-hub sits under. */
export interface HubTree {
	hubs: readonly Hub[];
	parent: ReadonlyMap<string, string>;
}

/** True for a hub: not a journal note, a title starting with ✱, and the tag `hub`. */
export function isHub(path: string, title: string, tags: readonly string[]): boolean {
	return placeFromPath(path) === undefined && title.startsWith("✱") && tags.includes("hub");
}

const byTitle = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }).compare;

/**
 * Orders `hubs` as ✱ Home lists them: the hubs Home links, in the order of `homeLinks`, then the rest by title. A hub is a
 * main hub when Home links it or no other hub does. Each other hub goes under the first hub that links it, and a sub-hub's
 * sub-hub joins the same main hub. Hubs that only link each other stay main hubs.
 */
export function hubTree(hubs: readonly Hub[], homeLinks: readonly string[]): HubTree {
	const isHubPath = new Set(hubs.map((hub) => hub.path));
	const rank = new Map<string, number>();
	for (const path of homeLinks) if (isHubPath.has(path) && !rank.has(path)) rank.set(path, rank.size);
	const sorted = [...hubs].sort((a, b) => (rank.get(a.path) ?? Infinity) - (rank.get(b.path) ?? Infinity) || byTitle(a.title, b.title));
	const linked = new Map(sorted.map((hub) => [hub.path, hub.links.filter((path) => isHubPath.has(path) && path !== hub.path)]));
	const linkedByHubs = new Set([...linked.values()].flat());
	const roots = new Set(sorted.filter((hub) => rank.has(hub.path) || !linkedByHubs.has(hub.path)).map((hub) => hub.path));
	const parent = new Map<string, string>();
	let pending = sorted.map((hub) => hub.path).filter((path) => !roots.has(path));
	for (;;) {
		const placed = pending.filter((path) => {
			const from = sorted.find((hub) => (roots.has(hub.path) || parent.has(hub.path)) && linked.get(hub.path)!.includes(path));
			if (from) parent.set(path, parent.get(from.path) ?? from.path);
			return !!from;
		});
		if (placed.length === 0) break;
		pending = pending.filter((path) => !placed.includes(path));
	}
	return { hubs: sorted, parent };
}

/**
 * The hub the bar names for the plain note at `note.path`, or undefined for ✱ Home. A hub names its main hub when it is a
 * sub-hub. Any other note names the first hub, in Home's order, that it links, that links it, or whose tags it carries.
 */
export function noteHub(tree: HubTree, note: { path: string; tags: readonly string[]; links: readonly string[] }): string | undefined {
	if (tree.hubs.some((hub) => hub.path === note.path)) return tree.parent.get(note.path);
	const links = new Set(note.links);
	const carries = (tag: string) => note.tags.some((own) => own === tag || own.startsWith(`${tag}/`));
	return tree.hubs.find((hub) => links.has(hub.path) || hub.links.includes(note.path) || hub.gathers.some(carries))?.path;
}
