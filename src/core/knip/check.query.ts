// `holdline knip check`: what the reports find against knip-baseline.json, every failure in one
// answer. It refuses, in order, a report it cannot trust, reports none of whose runs gave Knip's
// configuration hints (a hint would pass unseen), a missing baseline, one it cannot read or that
// holds two entries for a file, issue type and name, an entry whose issue type no report reports,
// then a base that names no commit and a baseline committed there that it cannot read. It lists
// what the baseline grew since that base, a file missing there being an empty baseline, a renamed
// file's entries followed to its new path (git failing to list the renames refuses it as an
// unresolved base). A
// configuration hint does not refuse it: it fails it, whatever the baseline holds. It writes
// nothing.
import { Effect } from "effect";
import type { KnipAnswer } from "../../contracts/knipAnswer.js";
import { baseOf, rekeyed, uncountedGrowthSince, withRenamedFrom } from "../baseline/index.js";
import type { BaselineAtBase, Rename, Renames } from "../baseline/index.js";
import { answerWith, pipeInto, refused } from "./answer.logic.js";
import type { Refusal } from "./answer.logic.js";
import { entriesOf, keyOf, movedTo, sizeOf, uncovered } from "./baseline.logic.js";
import type { KnipEntry } from "./baseline.logic.js";
import { BASELINE_FILE } from "./baseline.reader.js";
import type { Decision } from "./baseline.reader.js";
import { compare } from "./compare.logic.js";
import { byPlace } from "./findings.logic.js";
import { readReports } from "./reports.reader.js";
import type { ReportsInputs } from "./reports.reader.js";

/** What `check` gathers: the reports, the baseline's text, `null` when there is none, the base as
 *  the call names it, and the baseline committed there. */
export interface CheckInputs extends ReportsInputs {
  readonly baselineText: () => Effect.Effect<string | null>;
  readonly base: string;
  readonly baselineAtBase: () => Effect.Effect<BaselineAtBase>;
  /** The files git renamed between a commit and the working tree. */
  readonly renamesSince: (commit: string) => Effect.Effect<Renames>;
}

/** The base `check` compares with: its ref and commit, the entries committed there (none when the
 *  file is missing at that commit) and the files renamed since, or why `check` cannot start from
 *  it. */
type BaseRead =
  | {
      readonly ok: true;
      readonly base: { readonly ref: string; readonly commit: string };
      readonly entries: readonly KnipEntry[];
      readonly renames: readonly Rename[];
    }
  | { readonly ok: false; readonly refusal: Refusal };

const MISSING = `no ${BASELINE_FILE} to compare with: write it once with \`holdline knip init\` (${pipeInto("init")}).`;

/** The base with the files git renamed since its commit, or the refusal when git cannot list them. */
function withRenames(
  inputs: CheckInputs,
  base: { readonly ref: string; readonly commit: string },
  entries: readonly KnipEntry[],
): Effect.Effect<BaseRead> {
  return Effect.map(inputs.renamesSince(base.commit), (renamed): BaseRead => {
    if (renamed.ok) {
      return { ok: true, base, entries, renames: renamed.renames };
    }
    return {
      ok: false,
      refusal: {
        reason: "base-unresolved",
        message: `git could not list the files renamed since the base \`${base.ref}\`: ${renamed.message}`,
      },
    };
  });
}

/** Reads the baseline committed at the base, which a refusal names as ``<file> at `<ref>` ``, then
 *  the files git renamed since. */
function readBase(inputs: CheckInputs): Effect.Effect<BaseRead> {
  return Effect.gen(function* () {
    const resolved = baseOf(inputs.base, yield* inputs.baselineAtBase());
    if (!resolved.ok) {
      return resolved;
    }
    const { base, text } = resolved;
    if (text === null) {
      return yield* withRenames(inputs, base, []);
    }
    const read = entriesOf(text, `${BASELINE_FILE} at \`${base.ref}\``);
    return read.ok ? yield* withRenames(inputs, base, read.entries) : read;
  });
}

/** What grew in the working copy's entries since the base's, ordered by file, type and name. The
 *  base's entries of a renamed file are compared under its new path (a `files` entry's name too),
 *  and what grew there names the old one. */
const grownSince = (
  base: readonly KnipEntry[],
  now: readonly KnipEntry[],
  renames: readonly Rename[],
): NonNullable<KnipAnswer["grown"]> =>
  uncountedGrowthSince(rekeyed(base, renames, movedTo), now, {
    key: keyOf,
    reason: ({ reason }) => reason,
  })
    .map(({ entry: { file, type, name }, growth }) =>
      withRenamedFrom({ file, type, name, growth }, renames),
    )
    .toSorted(byPlace);

/** Decides `check`: the answer; nothing is ever written. */
export function check(inputs: CheckInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const read = yield* readReports(inputs, "check");
    if (!read.ok) {
      return refused("check", read.refusal);
    }
    const text = yield* inputs.baselineText();
    if (text === null) {
      return refused("check", { reason: "no-baseline", message: MISSING });
    }
    const baseline = entriesOf(text, BASELINE_FILE);
    if (!baseline.ok) {
      return refused("check", baseline.refusal);
    }
    const { entries } = baseline;
    const gap = uncovered(entries, read.report.reported, BASELINE_FILE);
    if (gap !== null) {
      return refused("check", gap);
    }
    const atBase = yield* readBase(inputs);
    if (!atBase.ok) {
      return refused("check", atBase.refusal);
    }
    const { past, stale, unreasoned } = compare(read.report, entries);
    return {
      answer: answerWith({
        tool: "knip",
        command: "check",
        past,
        stale,
        unreasoned: unreasoned.map(({ file, type, name }) => ({ file, type, name })),
        hints: read.report.hints,
        baseline: sizeOf(entries),
        base: atBase.base,
        grown: grownSince(atBase.entries, entries, atBase.renames),
      }),
      write: null,
    } satisfies Decision;
  });
}
