// Placeholder for the core thread. It decides which kind of journal note a path is.
// The core thread replaces the body with its JournalPlace rules. Keep `NoteKind` and `noteKind` exported:
// the areas call `noteKind(path)` to decide whether a note gets a bar and panels.

export type NoteKind = "day" | "month" | "quarter" | "years" | "home";

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The kind of journal note at a vault path such as `Daily/12-11.md` or `✱ December.md`. Undefined for any other note. */
export function noteKind(path: string): NoteKind | undefined {
	const day = /^Daily\/(\d\d)-(\d\d)\.md$/.exec(path);
	if (day) {
		const [month, date] = [Number(day[1]), Number(day[2])];
		return month >= 1 && month <= 12 && date >= 1 && date <= DAYS_IN_MONTH[month - 1]! ? "day" : undefined;
	}
	const name = /^✱ ([^/]+)\.md$/.exec(path)?.[1];
	if (name === "Home") return "home";
	if (name === "Years") return "years";
	if (name && /^Q[1-4]$/.test(name)) return "quarter";
	if (name && MONTHS.includes(name)) return "month";
	return undefined;
}
