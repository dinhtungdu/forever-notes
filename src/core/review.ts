// Review and Keep. A port of `JournalReview` in Markup's `JournalReview.swift`, and of `isHub` and `isActiveProject` in
// `LinkedHere.swift`. Each month, quarter and Years page lists lines from the places inside it, and Keep copies one into
// this year's section. Nothing is copied until Keep.
import { isDone, parseMarkedLine } from "./marks.ts";
import { dayDate, placeFromPath, placePath, type DayPlace, type Place } from "./place.ts";
import { addingYear, replacingYear, yearSection } from "./sections.ts";
import { journalLines } from "./tasks.ts";
import { trimSpaces } from "./text.ts";

/** Why a line is offered: marked ✱, checked off, linking a hub or active project (named by its title), or kept below. */
export type ReviewReason = { readonly kind: "important" } | { readonly kind: "done" } | { readonly kind: "linked"; readonly title: string } | { readonly kind: "kept" };

export interface Candidate {
	/** The line without its mark, as it would be kept. */
	readonly text: string;
	readonly reason: ReviewReason;
	/** The place it came from: a day, a month or a quarter. */
	readonly source: Place;
}

/** A stable id for a candidate, as Markup builds it: the source path and the text. */
export function candidateId(candidate: Candidate): string {
	return `${placePath(candidate.source)}|${candidate.text}`;
}

/** Where Keep writes in this year's section: under `Top three:` in a month, under `#### Review` in a quarter, at the end elsewhere. */
export function keepLabel(place: Place): string | undefined {
	return place.kind === "month" ? "Top three:" : place.kind === "quarter" ? "#### Review" : undefined;
}

/** Tags as Markup compares them: lowercased, without `#`. */
function normalTags(tags: readonly string[]): string[] {
	return tags.map((tag) => tag.replace(/^#/, "").toLowerCase());
}

/**
 * A hub gathers the notes on one topic: its file name starts with ✱ and it carries `#hub`. The journal's own ✱ notes
 * (Home, Years, quarters, months) are not hubs. As in Markup, the name only needs to start with ✱, with or without a space.
 */
export function isHub(path: string, tags: readonly string[]): boolean {
	if (placeFromPath(path)) return false;
	const name = path.slice(path.lastIndexOf("/") + 1).replace(/\.[^.]*$/, "");
	return name.startsWith("✱") && normalTags(tags).includes("hub");
}

/** A project carries `#project`. */
export function isProject(tags: readonly string[]): boolean {
	return normalTags(tags).includes("project");
}

/** A project that `#done` has not ended. */
export function isActiveProject(tags: readonly string[]): boolean {
	return isProject(tags) && !normalTags(tags).includes("done");
}

/** The targets of the `[[links]]` in one line, as written inside `[[ ]]` before any `|` or `#`. Links in inline code do not count. */
export function wikiLinks(line: string): string[] {
	const code = [...line.matchAll(/(`+).*?\1/g)].map((match) => [match.index, match.index + match[0].length] as const);
	return [...line.matchAll(/\[\[([^\]|#]+)(?:[^\]]*)\]\]/g)]
		.filter((match) => !code.some(([from, to]) => match.index < to && from < match.index + match[0].length))
		.map((match) => match[1]!);
}

/**
 * The lines of a month's days this year worth keeping: marked ✱, checked off, or linking to a hub or active project.
 * `linkedTitle` gives the title of the hub or active project a link names from the day file at `from`, if any.
 * Days come oldest first. February 29 has no lines outside leap years.
 */
export function candidatesFromDays(
	days: readonly { readonly place: DayPlace; readonly content: string }[],
	year: number,
	linkedTitle: (link: string, from: string) => string | undefined,
): Candidate[] {
	return days
		.flatMap((day) => {
			const date = dayDate(day.place, year);
			return date ? [{ date, day }] : [];
		})
		.sort((a, b) => a.date.getTime() - b.date.getTime())
		.flatMap(({ day }) =>
			journalLines(day.content)
				.filter((kept) => kept.year === year)
				.flatMap((kept): Candidate[] => {
					const line = kept.lines[0];
					const parsed = parseMarkedLine(line);
					const text = trimSpaces(parsed.text);
					if (text === "") return [];
					if (parsed.mark === "important") return [{ text, reason: { kind: "important" }, source: day.place }];
					if (isDone(line)) return [{ text, reason: { kind: "done" }, source: day.place }];
					const path = placePath(day.place);
					for (const link of wikiLinks(line)) {
						const title = linkedTitle(link, path);
						if (title !== undefined) return [{ text, reason: { kind: "linked", title }, source: day.place }];
					}
					return [];
				}),
		);
}

/**
 * What the months of a quarter, or the quarters of the years, kept this year: the list lines under their `Top three:`
 * or `Review` when they have one, else every list line of the year's section.
 */
export function candidatesFromKept(notes: readonly { readonly place: Place; readonly content: string }[], year: number): Candidate[] {
	return notes.flatMap((note) => {
		const body = yearSection(note.content, year, "years")?.body;
		return body === undefined ? [] : keptLines(body).map((text): Candidate => ({ text, reason: { kind: "kept" }, source: note.place }));
	});
}

/**
 * The kept lines of a year's text, without their marks. Markup's rule, kept as is: the scope after the label stops at
 * the first line that starts with `#`, even a `#tag` line.
 */
export function keptLines(body: string): string[] {
	const lines = body.split("\n");
	const start = lines.findIndex((line) => isLabel(line, "Top three:") || isLabel(line, "#### Review"));
	const scope = start < 0 ? lines : takeWhile(lines.slice(start + 1), (line) => !line.startsWith("#"));
	return scope
		.filter(isListLine)
		.map((line) => trimSpaces(parseMarkedLine(line).text))
		.filter((text) => text !== "");
}

/** True when this year's section of a month, quarter or Years note already holds the line, with or without a mark. */
export function isKept(content: string, text: string, year: number): boolean {
	const body = yearSection(content, year, "years")?.body;
	if (body === undefined) return false;
	const wanted = trimSpaces(text);
	return body.split("\n").some((line) => trimSpaces(parseMarkedLine(line).text) === wanted);
}

/**
 * The note's text with `text` kept as a list line in this year's section, under the place's label. A missing label or
 * year section is added. The rest of the file stays as it is. Markup's rule, kept as is: the item goes after the list
 * lines right under the label, so a blank line between the label and its list puts the item above that list.
 */
export function keeping(content: string, text: string, place: Place, year: number): string {
	const item = `- ${trimSpaces(text)}`;
	const body = yearSection(content, year, "years")?.body;
	const lines = (body ?? "").split("\n");
	while (lines.length && trimSpaces(lines.at(-1)!) === "") lines.pop();
	const label = keepLabel(place);
	if (label === undefined) lines.push(item);
	else {
		const at = lines.findIndex((line) => isLabel(line, label));
		if (at < 0) lines.push(label, item);
		else {
			let end = at + 1;
			while (end < lines.length && isListLine(lines[end]!)) end++;
			lines.splice(end, 0, item);
		}
	}
	const updated = lines.join("\n");
	const replaced = body === undefined ? undefined : replacingYear(content, year, updated, "years");
	return replaced ?? addingYear(content, { year, body: updated, headings: "years" });
}

/** `Top three:` matches any casing; `#### Review` matches a Review heading at any level. */
function isLabel(line: string, label: string): boolean {
	const trimmed = trimSpaces(line);
	if (label.startsWith("#")) return /^#{1,6}\s+Review\s*$/i.test(trimmed);
	return trimmed.toLowerCase() === label.toLowerCase();
}

function isListLine(line: string): boolean {
	return /^\s*([-*+]|\d+[.)])\s+/.test(line);
}

function takeWhile<T>(items: readonly T[], keep: (item: T) => boolean): T[] {
	const end = items.findIndex((item) => !keep(item));
	return end < 0 ? [...items] : items.slice(0, end);
}
