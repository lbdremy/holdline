// knip-baseline.json as the Knip commands reach it: its name in the folder holdline runs in, and
// what a use case decides to write to it.
import type { KnipAnswer } from "../../contracts/knipAnswer.js";
import type { Decision as SharedDecision } from "../baseline/index.js";

/** The file the Knip commands hold, in the folder holdline runs in. */
export const BASELINE_FILE = "knip-baseline.json";

/** What a use case decides: the answer, and the baseline's text to write (`null`: write nothing). */
export type Decision = SharedDecision<KnipAnswer>;
