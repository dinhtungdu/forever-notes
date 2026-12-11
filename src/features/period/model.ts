// The small rules behind the period panels, with no Obsidian imports so they run in plain Node tests.
import { placeName, type Candidate } from "../../core/index.ts";

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Where a date sits in a week that starts on Monday: Monday is 0, Sunday is 6. */
export function mondayIndex(date: Date): number {
	return (date.getDay() + 6) % 7;
}

/** True when the date is a later day than `today`, ignoring the time of day. */
export function isLater(date: Date, today: Date): boolean {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() > new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
}

export function isSameDay(a: Date, b: Date): boolean {
	return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

const days = (count: number) => (count === 1 ? "1 day" : `${count} days`);

/** The line under a month's title. The month we are in says "so far"; a month that has not started has nothing to count. */
export function monthSummary(count: number, year: number, when: "past" | "current" | "future"): string {
	if (when === "future") return "Nothing written yet";
	if (when === "current") return count === 0 ? `No days written in ${year} so far` : `${days(count)} written in ${year} so far`;
	return count === 0 ? "No days written" : `${days(count)} written`;
}

/** A quarter row's count, as in the mockup: "12 days". */
export function quarterCount(count: number): string {
	return days(count);
}

/** A Years row's count: "42 days written". */
export function yearsCount(count: number): string {
	return count === 0 ? "No days written" : `${days(count)} written`;
}

/** The small grey line under a candidate: where it came from and why it came up, such as "Dec 11 · ✱ line". */
export function candidateSource(candidate: Candidate, date: Date | undefined): string {
	const { reason, source } = candidate;
	if (reason.kind === "kept") return `Kept in ${placeName(source)}`;
	const why = reason.kind === "important" ? "✱ line" : reason.kind === "done" ? "done to-do" : `links ${reason.title}`;
	return date ? `${SHORT_MONTHS[date.getMonth()]} ${date.getDate()} · ${why}` : why;
}

/** A line cut into plain text and `[[links]]`. A link shows its alias, else its target. */
export function linkParts(text: string): { text: string; link: boolean }[] {
	const parts: { text: string; link: boolean }[] = [];
	let from = 0;
	for (const match of text.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g)) {
		if (match.index > from) parts.push({ text: text.slice(from, match.index), link: false });
		parts.push({ text: match[2] || match[1]!, link: true });
		from = match.index + match[0].length;
	}
	if (from < text.length) parts.push({ text: text.slice(from), link: false });
	return parts;
}
