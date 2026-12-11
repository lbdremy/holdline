// `holdline knip raise`: the knip-baseline.json committed at HEAD, raised to what Knip reports
// after a stricter setting is turned on. Every finding no entry holds is added (with `debt`, or the
// `--reason` text), every entry and reason is kept, and the entries no finding matches are named.
// It refuses, in prune's order, a report it cannot trust, a configuration hint, HEAD without a
// baseline it can read, an entry whose issue type no report reports, and then a working copy that
// holds neither HEAD's entries nor the raise's, which it would otherwise erase. A working copy that
// holds the raise already is left as it is, so that a formatter's bytes survive a second run.
import { Effect } from "effect";
import { holdline } from "../../contracts/holdline.js";
import { DEBT, workingCopyOf } from "../baseline/index.js";
import type { BaselineAtBase } from "../baseline/index.js";
import { answerWith, refused } from "./answer.logic.js";
import type { Refusal } from "./answer.logic.js";
import { entriesOf, keyOf, sizeOf, uncovered } from "./baseline.logic.js";
import type { KnipEntry } from "./baseline.logic.js";
import { BASELINE_FILE } from "./baseline.reader.js";
import type { Decision } from "./baseline.reader.js";
import { raised } from "./raise.logic.js";
import { readReports } from "./reports.reader.js";
import type { ReportsInputs } from "./reports.reader.js";

/** What `raise` gathers: the reports, the reason of the added entries (`null`: `debt`), the
 *  baseline committed at HEAD, and the working copy's text (`null`: no such file). */
export interface RaiseInputs extends ReportsInputs {
  readonly reason: string | null;
  readonly baselineAtHead: () => Effect.Effect<BaselineAtBase>;
  readonly baselineText: () => Effect.Effect<string | null>;
}

/** The commit every raise starts from. */
const HEAD = "HEAD";

const HINTED =
  "Knip gave a configuration hint, so it is not reading the project as configured; holdline raises no baseline from it.";

const NO_BASELINE: Refusal = {
  reason: "no-baseline",
  message: `${HEAD} holds no ${BASELINE_FILE}: write the first one with \`holdline knip init\`.`,
};

const MODIFIED: Refusal = {
  reason: "baseline-modified",
  message: `${BASELINE_FILE} differs from ${HEAD}'s: commit it, or restore it (\`git restore ${BASELINE_FILE}\`), then raise.`,
};

/** Everything compared of an entry: its file, issue type, name and reason. */
const entryText = (entry: KnipEntry): string => JSON.stringify([keyOf(entry), entry.reason]);

/** The working copy's entries, or `null` when there is no file, or none that can be read. */
const workingEntries = (text: string | null): readonly KnipEntry[] | null => {
  if (text === null) {
    return null;
  }
  const read = entriesOf(text, BASELINE_FILE);
  return read.ok ? read.entries : null;
};

/** Decides `raise`: the answer, and the raised baseline's text when the working copy is HEAD's. */
export function raise(inputs: RaiseInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const read = yield* readReports(inputs, "raise");
    if (!read.ok) {
      return refused("raise", read.refusal);
    }
    const { report } = read;
    if (report.hints.length > 0) {
      return refused("raise", { reason: "config-hints", message: HINTED }, report.hints);
    }
    const atHead = yield* inputs.baselineAtHead();
    if (atHead.kind !== "text") {
      return refused("raise", NO_BASELINE);
    }
    const head = entriesOf(atHead.text, `${BASELINE_FILE} at \`${HEAD}\``);
    if (!head.ok) {
      return refused("raise", head.refusal);
    }
    const gap = uncovered(head.entries, report.reported, BASELINE_FILE);
    if (gap !== null) {
      return refused("raise", gap);
    }
    const reason = inputs.reason ?? DEBT;
    const { entries, added, gone } = raised(head.entries, report, reason);
    const working = workingEntries(yield* inputs.baselineText());
    const copy = workingCopyOf({ working, head: head.entries, raised: entries }, entryText);
    if (copy === "modified") {
      return refused("raise", MODIFIED);
    }
    return {
      answer: answerWith({
        tool: "knip",
        command: "raise",
        past: [],
        stale: [],
        unreasoned: [],
        hints: [],
        baseline: sizeOf(entries),
        raised: { from: { ref: HEAD, commit: atHead.commit }, reason, added, gone },
      }),
      write: copy === "as-head" ? holdline.write("knip-baseline", { entries }) : null,
    } satisfies Decision;
  });
}
