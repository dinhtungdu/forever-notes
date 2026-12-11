// The list of features. Written once by the scaffold thread: a feature thread edits only its own folder, never this file.
import { feature as bar } from "./bar/index.ts";
import { feature as day } from "./day/index.ts";
import { feature as marks } from "./marks/index.ts";
import { feature as period } from "./period/index.ts";
import type { Feature } from "./types.ts";

export const features: Feature[] = [bar, day, period, marks];
