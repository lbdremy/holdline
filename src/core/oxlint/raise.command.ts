// `holdline oxlint raise`: the oxlint-baseline.json committed at HEAD, raised to what the code has
// after a rule is turned on. Every count past HEAD's baseline is accepted, as an added entry (with
// init's reason, or the `--reason` text) or by raising the entry's count, every entry and reason is
// kept, and the entries found 0 times are named. It refuses, in prune's order, a report it cannot
// trust, HEAD without a baseline it can read, and then a working copy that holds neither HEAD's
// entries nor the raise's, which it would otherwise erase. A working copy that holds the raise
// already is left as it is, so that a formatter's bytes survive a second run.
import { Effect } from "effect";
import { holdline } from "../../contracts/holdline.js";
import { DEBT, initialReason, raiseCounted, workingCopyOf } from "../baseline/index.js";
import type { BaselineAtBase, Entry, WorkingCopy } from "../baseline/index.js";
import { answerWith, refused } from "./answer.logic.js";
import type { Refusal } from "./answer.logic.js";
import { entriesOf, sizeOf } from "./baseline.logic.js";
import { BASELINE_FILE } from "./baseline.reader.js";
import type { Decision } from "./baseline.reader.js";
import { foundIn, readReportAndFiles } from "./code.reader.js";
import type { CodeInputs } from "./code.reader.js";
import type { OxlintKind, Ruleless } from "./found.logic.js";

/** What `raise` gathers: the code, the reason of the added entries (`null`: init's), the baseline
 *  committed at HEAD, and the working copy's text (`null`: no such file). */
export interface RaiseInputs extends CodeInputs {
  readonly reason: string | null;
  readonly baselineAtHead: () => Effect.Effect<BaselineAtBase>;
  readonly baselineText: () => Effect.Effect<string | null>;
}

/** The commit every raise starts from. */
const HEAD = "HEAD";

const NO_BASELINE: Refusal = {
  reason: "no-baseline",
  message: `${HEAD} holds no ${BASELINE_FILE}: write the first one with \`holdline oxlint init\`.`,
};

const MODIFIED: Refusal = {
  reason: "baseline-modified",
  message: `${BASELINE_FILE} differs from ${HEAD}'s: commit it, or restore it (\`git restore ${BASELINE_FILE}\`), then raise.`,
};

/** Everything compared of an entry: its file, rule, kind, count and reason. */
const entryText = ({ file, rule, kind, count, reason }: Entry<OxlintKind>): string =>
  JSON.stringify([file, rule, kind, count, reason]);

/** The working copy's entries, or `null` when there is no file, or none that can be read. */
const workingEntries = (text: string | null): readonly Entry<OxlintKind>[] | null => {
  if (text === null) {
    return null;
  }
  const read = entriesOf(text, BASELINE_FILE);
  return read.ok ? read.entries : null;
};

/** The key an entry and a row of the answer share: its file, rule and kind. */
const keyOf = ({
  file,
  rule,
  kind,
}: Readonly<{ file: string; rule: string; kind: string }>): string =>
  JSON.stringify([file, rule, kind]);

/** Each of the `added` rows with the reason the raised `entries` give it: `--reason`, `debt`, or
 *  its directives' own. */
function withReasons<R extends Readonly<{ file: string; rule: string; kind: string }>>(
  entries: readonly Entry<OxlintKind>[],
  added: readonly R[],
): readonly (R & { readonly reason: string })[] {
  const reasons = new Map(entries.map((entry) => [keyOf(entry), entry.reason]));
  return added.map((item) => ({ ...item, reason: reasons.get(keyOf(item)) ?? DEBT }));
}

/** The decision of a raise the working copy lets through: its answer, and the raised baseline's
 *  text when it is to be written. */
function decided({
  counted,
  ruleless,
  reason,
  commit,
  write,
}: Readonly<{
  counted: ReturnType<typeof raiseCounted<OxlintKind>>;
  ruleless: readonly Ruleless[];
  reason: string | null;
  commit: string;
  write: boolean;
}>): Decision {
  const { entries, added, raised, gone } = counted;
  return {
    answer: answerWith({
      tool: "oxlint",
      command: "raise",
      past: [],
      stale: [],
      unreasoned: [],
      ruleless,
      baseline: sizeOf(entries),
      raised: {
        from: { ref: HEAD, commit },
        reason: reason ?? DEBT,
        added: withReasons(entries, added),
        raised,
        gone,
      },
    }),
    write: write ? holdline.write("oxlint-baseline", { entries }) : null,
  };
}

/** Decides `raise`: the answer, and the raised baseline's text when the working copy is HEAD's. */
export function raise(inputs: RaiseInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const read = yield* readReportAndFiles(inputs, "raise");
    if (!read.ok) {
      return refused("raise", read.refusal);
    }
    const atHead = yield* inputs.baselineAtHead();
    if (atHead.kind !== "text") {
      return refused("raise", NO_BASELINE);
    }
    const head = entriesOf(atHead.text, `${BASELINE_FILE} at \`${HEAD}\``);
    if (!head.ok) {
      return refused("raise", head.refusal);
    }
    const { found, ruleless } = yield* foundIn(inputs, read.report, read.files);
    const { reason } = inputs;
    const counted = raiseCounted(found, head.entries, (item) => reason ?? initialReason(item));
    const working = workingEntries(yield* inputs.baselineText());
    const copy: WorkingCopy = workingCopyOf(
      { working, head: head.entries, raised: counted.entries },
      entryText,
    );
    if (copy === "modified") {
      return refused("raise", MODIFIED);
    }
    return decided({ counted, ruleless, reason, commit: atHead.commit, write: copy === "as-head" });
  });
}
