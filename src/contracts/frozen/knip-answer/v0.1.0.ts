// The shape of the format `knip-answer` released at 0.1.0, its first stamp: what `holdline knip
// check`, `prune` and `init` answer under `--json`, refusals included. Every failure the run found
// is listed under its own key, so one answer names them all. A finding is named by its file, its
// Knip issue type and its name, with no count. A released shape is never edited: the history lock
// pins this module's text, so a change takes a new stamp. It imports only `effect`, so that nothing
// outside its text can change the shape. 0.1.0 is the format's first stamp, so the module holds no
// upgrade.
import { Schema } from "effect";

/** Why a run gave no verdict on the code: each refusal exits 2 and writes nothing. */
const KnipRefusalReason = Schema.Literals([
  "stdin-terminal",
  "report-empty",
  "not-json",
  "not-knip-report",
  "report-invalid",
  "report-missing",
  "report-unreadable",
  "config-load-errors",
  "hints-unseen",
  "config-hints",
  "uncovered-type",
  "no-baseline",
  "baseline-unreadable",
  "duplicate-entries",
  "baseline-exists",
  "base-unresolved",
  "no-git",
]);

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

/** What names a finding or an entry: its file, its issue type and its name. */
const Named = Schema.Struct({ file: Schema.String, type: Schema.String, name: Schema.String });

/** An entry, named, with its reason. */
const Reasoned = Schema.Struct({ ...Named.fields, reason: Schema.String });

export const KnipAnswerV010 = Schema.Struct({
  tool: Schema.Literal("knip"),
  command: Schema.Literals(["check", "prune", "init"]),
  /** True exactly when the run exits 0. */
  ok: Schema.Boolean,
  refused: Schema.optionalKey(Schema.Struct({ reason: KnipRefusalReason, message: Schema.String })),
  /** Findings the baseline holds no entry for. */
  past: Schema.Array(Named),
  /** Entries of a reported type that no finding matches, with their reasons. */
  stale: Schema.Array(Reasoned),
  /** Entries whose reason is empty or only whitespace. */
  unreasoned: Schema.Array(Named),
  /** The configuration hints of the reports, once each. A refused run lists them only when it was
   *  refused for them (`config-hints`). */
  hints: Schema.Array(Schema.Struct({ type: Schema.String, identifier: Schema.String })),
  /** The baseline the run read: its entries and how many of them carry `debt`. */
  baseline: Schema.optionalKey(Schema.Struct({ entries: Count, debt: Count })),
  /** The base a `check` compared with: the ref the call named and the full commit it resolved to. */
  base: Schema.optionalKey(Schema.Struct({ ref: Schema.String, commit: Schema.String })),
  /** Why a `check` compared with no base: git does not answer in the project's folder (it is in no
   *  work tree, or git does not run) and the call named no base. Such an answer has no `base` and
   *  no `grown`. */
  noBase: Schema.optionalKey(Schema.Literals(["not-a-repository", "git-not-found"])),
  /** What grew since the base, one item per way an entry grew: a `check` that resolved its base sets
   *  it, empty when nothing grew. An entry holds no count, so it grows by being new or by `debt`
   *  relabelled as an exception. */
  grown: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        ...Named.fields,
        growth: Schema.Literals(["new-entry", "debt-relabelled"]),
        /** The path the file had at the base, when git renamed it since. */
        renamedFrom: Schema.optionalKey(Schema.String),
      }),
    ),
  ),
  /** The baseline the run wrote: its file, its entries and how many of them carry `debt`. */
  written: Schema.optionalKey(Schema.Struct({ file: Schema.String, entries: Count, debt: Count })),
  /** What `prune` did: the base the baseline was read from, and the stale entries it dropped, with
   *  their reasons. An entry HEAD holds and the base does not is erased without being listed. */
  pruned: Schema.optionalKey(
    Schema.Struct({ base: Schema.String, dropped: Schema.Array(Reasoned) }),
  ),
});
