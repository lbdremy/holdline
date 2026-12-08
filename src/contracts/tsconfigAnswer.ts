// The format `tsconfig-answer`, at its current stamp 0.1.0: what `holdline tsconfig check`, `prune`
// and `init` answer under `--json`, refusals included, for one configuration. Every failure the run
// found is listed under its own key, so one answer names them all. Before the first release the
// shape may change in place.
import { Schema } from "effect";
import type { WrittenDefinition } from "./format.js";

/** Why a run gave no verdict on the configuration: each refusal exits 2 and writes nothing. */
const TsconfigRefusalReason = Schema.Literals([
  "stdin-terminal",
  "stdin-empty",
  "not-json",
  "not-resolved-config",
  "resolved-invalid",
  "config-missing",
  "config-unreadable",
  "pipe-mismatch",
  "typescript-unknown",
  "typescript-unreadable",
  "no-baseline",
  "baseline-unreadable",
  "duplicate-entries",
  "not-listed",
  "already-listed",
  "base-unresolved",
  "no-git",
]);

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

const TsconfigAnswerShape = Schema.Struct({
  tool: Schema.Literal("tsconfig"),
  command: Schema.Literals(["check", "prune", "init"]),
  /** True exactly when the run exits 0. */
  ok: Schema.Boolean,
  refused: Schema.optionalKey(
    Schema.Struct({ reason: TsconfigRefusalReason, message: Schema.String }),
  ),
  /** The configuration checked, by its path from the project's root, with `/` between folders. */
  config: Schema.String,
  /** The running TypeScript's version. */
  typescript: Schema.optionalKey(Schema.String),
  /** The release of the newest set holdline ships, when the running TypeScript is newer. */
  newestSet: Schema.optionalKey(Schema.String),
  /** Options looser than the strictest without an entry: the effective value (`null`: not set and
   *  no boolean default) and the strictest. */
  looser: Schema.Array(
    Schema.Struct({
      option: Schema.String,
      value: Schema.NullOr(Schema.Boolean),
      strictest: Schema.Boolean,
    }),
  ),
  /** Entries no longer needed, with their reasons. */
  stale: Schema.Array(Schema.Struct({ option: Schema.String, reason: Schema.String })),
  /** Entries whose reason is empty or only whitespace. */
  unreasoned: Schema.Array(Schema.Struct({ option: Schema.String })),
  /** The checked configuration's entries, and how many of them carry `debt`. For `prune`, they are
   *  the base's entries for the configuration, counted before pruning. */
  baseline: Schema.optionalKey(Schema.Struct({ entries: Count, debt: Count })),
  /** The base a `check` compared with: the ref the call named and the full commit it resolved to. */
  base: Schema.optionalKey(Schema.Struct({ ref: Schema.String, commit: Schema.String })),
  /** Why a `check` compared with no base: git does not answer in the project's folder (it is in no
   *  work tree, or git does not run) and the call named no base. Such an answer has no `base` and
   *  no `grown`. */
  noBase: Schema.optionalKey(Schema.Literals(["not-a-repository", "git-not-found"])),
  /** The configurations the baseline file lists that the base does not, in written order. They
   *  cover the whole file, not only `config`. A `check` that resolved its base sets it. */
  grownConfigs: Schema.optionalKey(Schema.Array(Schema.String)),
  /** What grew in the whole file since the base, whichever configuration `config` names, one item
   *  per way an entry grew, ordered by configuration then option. An entry holds no count, so it
   *  grows by being new or by `debt` relabelled as an exception. */
  grown: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        config: Schema.String,
        option: Schema.String,
        growth: Schema.Literals(["new-entry", "debt-relabelled"]),
      }),
    ),
  ),
  /** What `init` wrote: the baseline's file, the options added to the configuration in the order
   *  written, the options its entries accept (one `debt` entry each), and the configuration's
   *  entries and how many of them carry `debt`. */
  written: Schema.optionalKey(
    Schema.Struct({
      file: Schema.String,
      added: Schema.Array(Schema.String),
      accepted: Schema.Array(Schema.String),
      entries: Count,
      debt: Count,
    }),
  ),
  /** What `prune` did: the base the baseline was read from, and the entries it dropped, by option,
   *  with their reasons. The dropped entries are the base's entries for the checked configuration
   *  that the written file no longer holds: no longer needed, or absent at HEAD. The written file
   *  holds only what both the base and HEAD hold, so an entry HEAD holds and the base does not is
   *  erased without being listed. */
  pruned: Schema.optionalKey(
    Schema.Struct({
      base: Schema.String,
      dropped: Schema.Array(Schema.Struct({ option: Schema.String, reason: Schema.String })),
    }),
  ),
});

/** A `tsconfig-answer`'s body: every key but `$schema`. */
export type TsconfigAnswer = typeof TsconfigAnswerShape.Type;

/** A refusal's reason. */
export type TsconfigRefusalReasonName = typeof TsconfigRefusalReason.Type;

/** The definition `holdline.ts` registers. */
export const tsconfigAnswer: WrittenDefinition<
  "tsconfig-answer",
  typeof TsconfigAnswerShape,
  never
> = {
  name: "tsconfig-answer",
  stamp: "0.1.0",
  shape: TsconfigAnswerShape,
  comment: null,
  frozen: [],
};
