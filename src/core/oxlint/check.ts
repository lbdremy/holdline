// `holdline oxlint check`: what the code has against oxlint-baseline.json, every failure in one
// answer. It refuses, in order, a report it cannot trust, a missing baseline, one it cannot read and
// one with two entries for a file, rule and kind, and reads the comments only after. It writes
// nothing.
import { Effect } from "effect";
import { holdline } from "../../contracts/holdline.js";
import { compare, DEBT, repeatedKeys } from "../baseline/index.js";
import type { Entry } from "../baseline/index.js";
import { answerWith, BASELINE_FILE, pipeInto, refused } from "./answer.js";
import type { Decision, Refusal } from "./answer.js";
import type { OxlintKind } from "./found.js";
import { foundIn, readReportAndFiles } from "./read.js";
import type { CodeInputs } from "./read.js";

/** What `check` gathers: the code, and the baseline's text, `null` when there is none. */
export interface CheckInputs extends CodeInputs {
  readonly baselineText: () => Effect.Effect<string | null>;
}

/** The baseline's entries, or why `check` cannot compare with them. */
type BaselineRead =
  | { readonly ok: true; readonly entries: readonly Entry<OxlintKind>[] }
  | { readonly ok: false; readonly refusal: Refusal };

const refuse = (reason: Refusal["reason"], message: string): BaselineRead => ({
  ok: false,
  refusal: { reason, message },
});

function readEntries(text: string | null): BaselineRead {
  if (text === null) {
    return refuse(
      "no-baseline",
      `no ${BASELINE_FILE} to compare with: write it once with \`holdline oxlint init\` (${pipeInto("init")}).`,
    );
  }
  const read = holdline.parse["oxlint-baseline"](text);
  if (!read.ok) {
    const { kind, message } = read.failure;
    return refuse("baseline-unreadable", `${BASELINE_FILE} cannot be read (${kind}): ${message}`);
  }
  const { entries } = read.value;
  const repeated = repeatedKeys(entries);
  if (repeated.length > 0) {
    const named = repeated.map(({ file, rule, kind }) => `${file} ${rule} ${kind}`).join(", ");
    return refuse(
      "duplicate-entries",
      `${BASELINE_FILE} holds more than one entry for ${named}: keep one entry per file, rule and kind.`,
    );
  }
  return { ok: true, entries };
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
    const { found, ruleless } = yield* foundIn(inputs, read.report, read.files);
    return {
      answer: answerWith({
        tool: "oxlint",
        command: "check",
        ...compare(found, entries),
        ruleless,
        baseline: {
          entries: entries.length,
          debt: entries.filter(({ reason }) => reason === DEBT).length,
        },
      }),
      write: null,
    } satisfies Decision;
  });
}
