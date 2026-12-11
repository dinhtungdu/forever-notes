// The small rules behind the period panels, with no Obsidian imports so they run in plain Node tests.

/** A count of days: "1 day", "12 days". A quarter's rows show it as is. */
export const dayCount = (count: number) => (count === 1 ? "1 day" : `${count} days`);

/** The line under a month's title. The month we are in says "so far"; a month that has not started has nothing to count. */
export function monthSummary(count: number, year: number, when: "past" | "current" | "future"): string {
	if (when === "future") return "Nothing written yet";
	if (when === "current") return count === 0 ? `No days written in ${year} so far` : `${dayCount(count)} written in ${year} so far`;
	return count === 0 ? "No days written" : `${dayCount(count)} written`;
}

/** A Years row's count: "42 days written". */
export function yearsCount(count: number): string {
	return count === 0 ? "No days written" : `${dayCount(count)} written`;
}
