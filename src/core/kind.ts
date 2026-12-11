// Which kind of journal note a path is. The areas call `noteKind(path)` to decide whether a note gets a bar and panels.
import { placeFromPath, type Place } from "./place.ts";

export type NoteKind = Place["kind"];

/** The kind of journal note at a vault path such as `Daily/12-11.md` or `✱ December.md`. Undefined for any other note. */
export function noteKind(path: string): NoteKind | undefined {
	return placeFromPath(path)?.kind;
}
