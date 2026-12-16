// `holdline tsconfig raise`: the tsconfig-baseline.json committed at HEAD, raised to what the
// checked configuration sets looser after the strictest set gains an option. Every looser option no
// entry of the configuration accepts is added (with `debt`, or the `--reason` text), every entry,
// every other configuration and the `configs` list are kept, and the entries no longer needed are
// named. It refuses, in prune's order, what config.reader.ts refuses (stdin, the named
// configuration, the pipe guard, the version), HEAD without a baseline it can read, a configuration
// HEAD does not list, and then a working copy that holds neither HEAD's baseline nor the raise's,
// which it would otherwise erase. A working copy that holds the raise already is left as it is, so
// that a formatter's bytes survive a second run.
import { Effect } from "effect";
import { writeTsconfigBaselineV010 } from "../../contracts/tsconfigBaseline.js";
import { DEBT, workingCopyOf } from "../baseline/index.js";
import type { BaselineAtBase } from "../baseline/index.js";
import { answerWith, refused } from "./answer.logic.js";
import type { Refusal } from "./answer.logic.js";
import {
  entriesFor,
  isListed,
  raisedBaseline,
  readBaseline,
  sizeOf,
  staleEntries,
  unaccepted,
} from "./baseline.logic.js";
import type { TsconfigBaseline, TsconfigEntry } from "./baseline.logic.js";
import { BASELINE_FILE, readConfig } from "./config.reader.js";
import type { ConfigInputs, ConfigRead, Decision } from "./config.reader.js";
import { looserOptions } from "./effective.logic.js";

/** What `raise` gathers: what every command reads, the reason of the added entries (`null`:
 *  `debt`), the baseline committed at HEAD, and the working copy's text of a baseline file
 *  (`null`: no such file). */
export interface RaiseInputs extends ConfigInputs {
  readonly reason: string | null;
  readonly baselineAtHead: () => Effect.Effect<BaselineAtBase>;
  readonly baselineText: (file: string) => Effect.Effect<string | null>;
}

/** The commit every raise starts from. */
const HEAD = "HEAD";

const NO_BASELINE: Refusal = {
  reason: "no-baseline",
  message: `${HEAD} holds no ${BASELINE_FILE}: write the first one with \`holdline tsconfig init\`.`,
};

const MODIFIED: Refusal = {
  reason: "baseline-modified",
  message: `${BASELINE_FILE} differs from ${HEAD}'s: commit it, or restore it (\`git restore ${BASELINE_FILE}\`), then raise.`,
};

const unlisted = (project: string): Refusal => ({
  reason: "not-listed",
  message: `${project} is not listed in ${BASELINE_FILE} at ${HEAD}: list it once with \`holdline tsconfig init --project ${project}\`.`,
});

/** Everything compared of an entry: its configuration, option and reason. */
const entryText = ({ config, option, reason }: TsconfigEntry): string =>
  JSON.stringify([config, option, reason]);

/** The working copy's entries, or `null` when there is no file, none that can be read, or one
 *  whose `configs` list is not `configs`, in that order. */
function workingEntries(
  text: string | null,
  configs: TsconfigBaseline["configs"],
): readonly TsconfigEntry[] | null {
  if (text === null) {
    return null;
  }
  const read = readBaseline(text, BASELINE_FILE);
  return read.ok && JSON.stringify(read.baseline.configs) === JSON.stringify(configs)
    ? read.baseline.entries
    : null;
}

/** HEAD's baseline listing the configuration, with the commit it was read at, or why `raise`
 *  cannot start from it. */
type Head =
  | { readonly ok: true; readonly commit: string; readonly baseline: TsconfigBaseline }
  | { readonly ok: false; readonly refusal: Refusal };

/** What HEAD holds for `project`. */
function headOf(atHead: BaselineAtBase, project: string): Head {
  if (atHead.kind !== "text") {
    return { ok: false, refusal: NO_BASELINE };
  }
  const read = readBaseline(atHead.text, `${BASELINE_FILE} at \`${HEAD}\``);
  if (!read.ok) {
    return read;
  }
  return isListed(read.baseline, project)
    ? { ok: true, commit: atHead.commit, baseline: read.baseline }
    : { ok: false, refusal: unlisted(project) };
}

/** The raise of `baseline` for `project`: the baseline it gives, the entries added to the
 *  configuration, with `reason`, and those it no longer needs. */
function raiseOf(
  baseline: TsconfigBaseline,
  { flags, running, set }: Extract<ConfigRead, { readonly ok: true }>,
  { project, reason }: Readonly<{ project: string; reason: string }>,
): {
  readonly raised: TsconfigBaseline;
  readonly added: readonly { readonly option: string; readonly reason: string }[];
  readonly gone: ReturnType<typeof staleEntries>;
} {
  const own = entriesFor(baseline, project);
  const looser = looserOptions(flags, running.at);
  const options = unaccepted(looser, own).map(({ option }) => option);
  return {
    raised: raisedBaseline(baseline, { config: project, options, reason }),
    added: options.map((option) => ({ option, reason })),
    gone: staleEntries(own, looser, set),
  };
}

/** Decides `raise`: the answer, and the raised baseline's text when the working copy is HEAD's. */
export function raise(inputs: RaiseInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const { project } = inputs;
    const read = yield* readConfig(inputs, "raise");
    if (!read.ok) {
      return refused("raise", project, read.refusal);
    }
    const head = headOf(yield* inputs.baselineAtHead(), project);
    if (!head.ok) {
      return refused("raise", project, head.refusal);
    }
    const reason = inputs.reason ?? DEBT;
    const { raised, added, gone } = raiseOf(head.baseline, read, { project, reason });
    const working = workingEntries(
      yield* inputs.baselineText(BASELINE_FILE),
      head.baseline.configs,
    );
    const copy = workingCopyOf(
      { working, head: head.baseline.entries, raised: raised.entries },
      entryText,
    );
    if (copy === "modified") {
      return refused("raise", project, MODIFIED);
    }
    const { running } = read;
    return {
      answer: answerWith({
        tool: "tsconfig",
        command: "raise",
        config: project,
        typescript: running.version,
        ...(running.newestSet === null ? {} : { newestSet: running.newestSet }),
        looser: [],
        stale: [],
        unreasoned: [],
        baseline: sizeOf(entriesFor(raised, project)),
        raised: { from: { ref: HEAD, commit: head.commit }, reason, added, gone },
      }),
      writes:
        copy === "as-head"
          ? [{ file: BASELINE_FILE, kind: "baseline", text: writeTsconfigBaselineV010(raised) }]
          : [],
    } satisfies Decision;
  });
}
