// oxlint-baseline.json as the Oxlint commands reach it: its name in the directory Oxlint ran in, the
// port that reads it as a commit holds it, and what a use case decides to write to it.
import type { CheckAnswer } from "../../contracts/checkAnswer.js";

/** The file the Oxlint commands hold, in the directory Oxlint ran in. */
export const BASELINE_FILE = "oxlint-baseline.json";

/** The baseline as a commit holds it: its text, none at that commit, or no such commit. */
export type BaselineAtBase =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "missing" }
  | { readonly kind: "unresolved" };

/** What a use case decides: the answer, and the baseline's text to write (`null`: write nothing). */
export interface Decision {
  readonly answer: CheckAnswer;
  readonly write: string | null;
}
