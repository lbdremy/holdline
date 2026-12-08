// `holdline oxlint check`: what the code has against oxlint-baseline.json, every failure in one
// answer. It refuses, in order, a report it cannot trust, a missing baseline, one it cannot read and
// one with two entries for a file, rule and kind, then a base that names no commit and a baseline
// committed there that it cannot read, and reads the comments only after. What grew since that
// base is listed beside every other failure, the entries of a renamed file followed to its new path;
// git failing to list the renames refuses as an unresolved base. Without git and without a base
// named, it compares with none and says why. It writes nothing.
import { Effect } from "effect";
import {
  baseOf,
  compare,
  growthSince,
  ordered,
  rekeyed,
  textOf,
  withRenamedFrom,
} from "../baseline/index.js";
import type { CheckAnswer } from "../../contracts/checkAnswer.js";
import type { BaselineAtBase, CheckBase, Entry, Rename, Renames } from "../baseline/index.js";
import { answerWith, pipeInto, refused } from "./answer.logic.js";
import type { Refusal } from "./answer.logic.js";
import { entriesOf, refuseBaseline, sizeOf } from "./baseline.logic.js";
import type { BaselineRead } from "./baseline.logic.js";
import { BASELINE_FILE } from "./baseline.reader.js";
import type { Decision } from "./baseline.reader.js";
import { foundIn, readReportAndFiles } from "./code.reader.js";
import type { CodeInputs } from "./code.reader.js";
import type { OxlintKind } from "./found.logic.js";

/** What `check` gathers: the code, the baseline's text, `null` when there is none, the base as the
 *  call names it (or none, and why), and the baseline committed at a ref. */
export interface CheckInputs extends CodeInputs {
  readonly baselineText: () => Effect.Effect<string | null>;
  readonly base: CheckBase;
  readonly baselineAtBase: (ref: string) => Effect.Effect<BaselineAtBase>;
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
      readonly entries: readonly Entry<OxlintKind>[];
      readonly renames: readonly Rename[];
    }
  | { readonly ok: false; readonly refusal: Refusal };

function readEntries(text: string | null): BaselineRead {
  return text === null
    ? refuseBaseline(
        "no-baseline",
        `no ${BASELINE_FILE} to compare with: write it once with \`holdline oxlint init\` (${pipeInto("init")}).`,
      )
    : entriesOf(text, BASELINE_FILE);
}

/** The base with the files git renamed since its commit, or the refusal when git cannot list them. */
function withRenames(
  inputs: CheckInputs,
  base: { readonly ref: string; readonly commit: string },
  entries: readonly Entry<OxlintKind>[],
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

/** Reads the baseline committed at the base `ref`, which a refusal names as ``<file> at `<ref>` ``,
 *  then the files git renamed since. */
function readBase(inputs: CheckInputs, ref: string): Effect.Effect<BaseRead> {
  return Effect.gen(function* () {
    const resolved = baseOf(ref, yield* inputs.baselineAtBase(ref));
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

/** What grew in the working copy's entries since the base's, as the answer lists it: ordered by
 *  file, rule and kind like every list, an entry that grew two ways keeping `higher-count` first.
 *  The base's entries of a renamed file are compared under its new path, and what grew there names
 *  the old one. */
const grownSince = (
  base: readonly Entry<OxlintKind>[],
  now: readonly Entry<OxlintKind>[],
  renames: readonly Rename[],
): NonNullable<CheckAnswer["grown"]> =>
  ordered(
    growthSince(
      rekeyed(base, renames, (entry, file) => ({ ...entry, file })),
      now,
      {
        key: textOf,
        reason: ({ reason }) => reason,
        count: ({ count }) => count,
      },
    ).map(({ entry: { file, rule, kind, count }, growth, base: before }) =>
      withRenamedFrom({ file, rule, kind, growth, base: before, count }, renames),
    ),
  );

/** What the answer says of the base: the base and what grew since it, or why there is none. */
type Since =
  | { readonly ok: true; readonly keys: Pick<CheckAnswer, "base" | "grown" | "noBase"> }
  | { readonly ok: false; readonly refusal: Refusal };

/** What grew in the working copy's `entries` since the base the call names, or why `check`
 *  compares with none. */
function sinceBase(
  inputs: CheckInputs,
  entries: readonly Entry<OxlintKind>[],
): Effect.Effect<Since> {
  const { base } = inputs;
  if (typeof base !== "string") {
    return Effect.succeed({ ok: true, keys: { noBase: base.none } });
  }
  return Effect.map(readBase(inputs, base), (read): Since =>
    read.ok
      ? {
          ok: true,
          keys: { base: read.base, grown: grownSince(read.entries, entries, read.renames) },
        }
      : read,
  );
}

/** Decides `check`: the answer; nothing is ever written. */
export function check(inputs: CheckInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const read = yield* readReportAndFiles(inputs, "check");
    if (!read.ok) {
      return refused("check", read.refusal);
    }
    const baseline = readEntries(yield* inputs.baselineText());
    if (!baseline.ok) {
      return refused("check", baseline.refusal);
    }
    const { entries } = baseline;
    const since = yield* sinceBase(inputs, entries);
    if (!since.ok) {
      return refused("check", since.refusal);
    }
    const { found, ruleless } = yield* foundIn(inputs, read.report, read.files);
    return {
      answer: answerWith({
        tool: "oxlint",
        command: "check",
        ...compare(found, entries),
        ruleless,
        baseline: sizeOf(entries),
        ...since.keys,
      }),
      write: null,
    } satisfies Decision;
  });
}
