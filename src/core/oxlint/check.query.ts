// `holdline oxlint check`: what the code has against oxlint-baseline.json, every failure in one
// answer. It refuses, in order, a report it cannot trust, a missing baseline, one it cannot read and
// one with two entries for a file, rule and kind, then a base that names no commit and a baseline
// committed there that it cannot read, and reads the comments only after. What grew since that
// base is listed beside every other failure. It writes nothing.
import { Effect } from "effect";
import { baseOf, compare, growthSince, ordered, textOf } from "../baseline/index.js";
import type { CheckAnswer } from "../../contracts/checkAnswer.js";
import type { BaselineAtBase, Entry } from "../baseline/index.js";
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
 *  call names it, and the baseline committed there. */
export interface CheckInputs extends CodeInputs {
  readonly baselineText: () => Effect.Effect<string | null>;
  readonly base: string;
  readonly baselineAtBase: () => Effect.Effect<BaselineAtBase>;
}

/** The base `check` compares with: its ref and commit and the entries committed there (none when
 *  the file is missing at that commit), or why `check` cannot start from it. */
type BaseRead =
  | {
      readonly ok: true;
      readonly base: { readonly ref: string; readonly commit: string };
      readonly entries: readonly Entry<OxlintKind>[];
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

/** Reads the baseline committed at the base, which a refusal names as ``<file> at `<ref>` ``. */
function readBase(inputs: CheckInputs): Effect.Effect<BaseRead> {
  return Effect.gen(function* () {
    const resolved = baseOf(inputs.base, yield* inputs.baselineAtBase());
    if (!resolved.ok) {
      return resolved;
    }
    const { base, text } = resolved;
    if (text === null) {
      return { ok: true, base, entries: [] };
    }
    const read = entriesOf(text, `${BASELINE_FILE} at \`${base.ref}\``);
    return read.ok ? { ok: true, base, entries: read.entries } : read;
  });
}

/** What grew in the working copy's entries since the base's, as the answer lists it: ordered by
 *  file, rule and kind like every list, an entry that grew two ways keeping `higher-count` first. */
const grownSince = (
  base: readonly Entry<OxlintKind>[],
  now: readonly Entry<OxlintKind>[],
): NonNullable<CheckAnswer["grown"]> =>
  ordered(
    growthSince(base, now, {
      key: textOf,
      reason: ({ reason }) => reason,
      count: ({ count }) => count,
    }).map(({ entry: { file, rule, kind, count }, growth, base: before }) => ({
      file,
      rule,
      kind,
      growth,
      base: before,
      count,
    })),
  );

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
    const atBase = yield* readBase(inputs);
    if (!atBase.ok) {
      return refused("check", atBase.refusal);
    }
    const { found, ruleless } = yield* foundIn(inputs, read.report, read.files);
    return {
      answer: answerWith({
        tool: "oxlint",
        command: "check",
        ...compare(found, entries),
        ruleless,
        baseline: sizeOf(entries),
        base: atBase.base,
        grown: grownSince(atBase.entries, entries),
      }),
      write: null,
    } satisfies Decision;
  });
}
