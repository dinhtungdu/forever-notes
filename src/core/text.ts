// Small text helpers that match how Markup's Swift code trims and reads numbers, so the ports behave the same.

const SPACES = "\\t\\p{Zs}";
const SPACES_AND_NEWLINES = "\\t\\n\\v\\f\\r\\u0085\\u2028\\u2029\\p{Zs}";
const outerSpaces = new RegExp(`^[${SPACES}]+|[${SPACES}]+$`, "gu");
const outerSpacesAndNewlines = new RegExp(`^[${SPACES_AND_NEWLINES}]+|[${SPACES_AND_NEWLINES}]+$`, "gu");

/** Swift's `trimmingCharacters(in: .whitespaces)`: spaces and tabs, not line breaks. */
export function trimSpaces(text: string): string {
	return text.replace(outerSpaces, "");
}

/** Swift's `trimmingCharacters(in: .whitespacesAndNewlines)`. */
export function trimAll(text: string): string {
	return text.replace(outerSpacesAndNewlines, "");
}

/** Swift's `Int(text)`: an optional sign, then ASCII digits only. */
export function swiftInt(text: string): number | undefined {
	return /^[+-]?[0-9]+$/.test(text) ? Number(text) : undefined;
}

/** The number of characters as a person counts them (Swift's `count`), close enough for the short names checked here. */
export function charCount(text: string): number {
	return [...text].length;
}
