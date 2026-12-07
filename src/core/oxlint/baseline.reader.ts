// oxlint-baseline.json as the Oxlint commands reach it: its name in the directory Oxlint ran in, and
// what a use case decides to write to it. The port that reads it as a commit holds it is the shared
// baseline's (`BaselineAtBase`).
import type { CheckAnswer } from "../../contracts/checkAnswer.js";
import type { Decision as SharedDecision } from "../baseline/index.js";

/** The file the Oxlint commands hold, in the directory Oxlint ran in. */
export const BASELINE_FILE = "oxlint-baseline.json";

/** What a use case decides: the answer, and the baseline's text to write (`null`: write nothing). */
export type Decision = SharedDecision<CheckAnswer>;
