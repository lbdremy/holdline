// The format `check-answer`, at its current stamp 0.1.0: what `holdline oxlint check`, `prune` and
// `init` answer under `--json`, refusals included. Every failure the run found is listed under its
// own key, so one answer names them all. Before the first release the shape may change in place.
import { Schema } from "effect";
import type { WrittenDefinition } from "./format.js";

/** Why a run gave no verdict on the code: each refusal exits 2 and writes nothing. */
const RefusalReason = Schema.Literals([
  "stdin-terminal",
  "stdin-empty",
  "not-json",
  "not-oxlint-report",
  "report-invalid",
  "file-count",
  "no-file-list",
  "no-baseline",
  "baseline-unreadable",
  "duplicate-entries",
  "baseline-exists",
  "base-unresolved",
  "no-git",
]);

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

/** A file, a rule and a kind, with the entry's count and the count found in the code. */
const Counted = Schema.Struct({
  file: Schema.String,
  rule: Schema.String,
  kind: Schema.String,
  baseline: Count,
  found: Count,
});

const CheckAnswerShape = Schema.Struct({
  tool: Schema.Literal("oxlint"),
  command: Schema.Literals(["check", "prune", "init"]),
  /** True exactly when the run exits 0. */
  ok: Schema.Boolean,
  refused: Schema.optionalKey(Schema.Struct({ reason: RefusalReason, message: Schema.String })),
  past: Schema.Array(Counted),
  stale: Schema.Array(Counted),
  unreasoned: Schema.Array(
    Schema.Struct({ file: Schema.String, rule: Schema.String, kind: Schema.String }),
  ),
  ruleless: Schema.Array(
    Schema.Struct({
      file: Schema.String,
      line: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
      directive: Schema.String,
    }),
  ),
  /** The baseline the run read: its entries and how many of them carry `debt`. */
  baseline: Schema.optionalKey(Schema.Struct({ entries: Count, debt: Count })),
  /** The base a `check` compared with: the ref the call named and the full commit it resolved to. */
  base: Schema.optionalKey(Schema.Struct({ ref: Schema.String, commit: Schema.String })),
  /** Why a `check` compared with no base: git does not answer in the project's folder (it is in no
   *  work tree, or git does not run) and the call named no base. Such an answer has no `base` and
   *  no `grown`. */
  noBase: Schema.optionalKey(Schema.Literals(["not-a-repository", "git-not-found"])),
  /** What grew since the base, one item per way an entry grew: a `check` that resolved its base sets
   *  it, empty when nothing grew. `base` is the count the base held for the key, 0 when it is new. */
  grown: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        file: Schema.String,
        rule: Schema.String,
        kind: Schema.String,
        growth: Schema.Literals(["new-entry", "higher-count", "debt-relabelled"]),
        base: Count,
        count: Count,
        /** The path the file had at the base, when git renamed it since. */
        renamedFrom: Schema.optionalKey(Schema.String),
      }),
    ),
  ),
  pruned: Schema.optionalKey(
    Schema.Struct({
      base: Schema.String,
      lowered: Schema.Array(Counted),
      dropped: Schema.Array(Counted),
    }),
  ),
  /** The baseline the run wrote: its file, its entries and how many of them carry `debt`. */
  written: Schema.optionalKey(Schema.Struct({ file: Schema.String, entries: Count, debt: Count })),
});

/** A `check-answer`'s body: every key but `$schema`. */
export type CheckAnswer = typeof CheckAnswerShape.Type;

/** A refusal's reason. */
export type RefusalReasonName = typeof RefusalReason.Type;

/** The definition `holdline.ts` registers. */
export const checkAnswer: WrittenDefinition<"check-answer", typeof CheckAnswerShape, never> = {
  name: "check-answer",
  stamp: "0.1.0",
  shape: CheckAnswerShape,
  comment: null,
  frozen: [],
};
