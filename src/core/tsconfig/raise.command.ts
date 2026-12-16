// `holdline tsconfig raise`: the configuration's own baseline file committed at HEAD, raised to what
// the checked configuration sets looser after the strictest set gains an option. Every looser option
// no entry accepts is added (with `debt`, or the `--reason` text), every entry is kept, and the
// entries no longer needed are named. It reads and writes no other configuration's file, so raises of
// several configurations need no commit between them. It refuses, in order, what config.reader.ts
// refuses (stdin, the named configuration, the pipe guard, the version), a tsconfig-baseline.json at
// HEAD listing several configurations, a file at HEAD it cannot read, that holds two entries for an
// option or that names another configuration, a configuration HEAD holds no file for, and then a
// working copy whose file holds neither HEAD's entries nor the raise's, which it would otherwise
// erase. A working copy that holds the raise already is left as it is, so that a formatter's bytes
// survive a second run.
import { Effect } from "effect";
import { holdline } from "../../contracts/holdline.js";
import { DEBT, workingCopyOf } from "../baseline/index.js";
import type { BaselineAtBase } from "../baseline/index.js";
import { answerWith, refused } from "./answer.logic.js";
import type { Refusal } from "./answer.logic.js";
import { entriesFor, raisedBaseline, sizeOf, staleEntries, unaccepted } from "./baseline.logic.js";
import type { TsconfigBaseline, TsconfigEntry } from "./baseline.logic.js";
import {
  baselineFileFor,
  isLegacy,
  LEGACY_FILE,
  legacyRefusalAt,
  readStartingBaseline,
} from "./configBaseline.logic.js";
import { readConfig } from "./config.reader.js";
import type { ConfigInputs, ConfigRead, Decision } from "./config.reader.js";
import { looserOptions } from "./effective.logic.js";

/** What `raise` gathers: what every command reads, the reason of the added entries (`null`:
 *  `debt`), a baseline file committed at HEAD, and the working copy's text of a baseline file
 *  (`null`: no such file). */
export interface RaiseInputs extends ConfigInputs {
  readonly reason: string | null;
  readonly baselineAtHead: (file: string) => Effect.Effect<BaselineAtBase>;
  readonly baselineText: (file: string) => Effect.Effect<string | null>;
}

/** The commit every raise starts from. */
const HEAD = "HEAD";

const noBaseline = (file: string, project: string): Refusal => ({
  reason: "no-baseline",
  message: `${HEAD} holds no ${file}: write the first one with \`holdline tsconfig init --project ${project}\`.`,
});

const modified = (file: string): Refusal => ({
  reason: "baseline-modified",
  message: `${file} differs from ${HEAD}'s: commit it, or restore it (\`git restore ${file}\`), then raise.`,
});

/** Everything compared of an entry: its configuration, option and reason. */
const entryText = ({ config, option, reason }: TsconfigEntry): string =>
  JSON.stringify([config, option, reason]);

/** The working copy's entries for `project` in the text of its own file, or `null` when there is no
 *  file, a legacy one, one that cannot be read or one naming another configuration. */
function workingEntries(text: string | null, project: string): readonly TsconfigEntry[] | null {
  if (text === null || isLegacy(text)) {
    return null;
  }
  const read = readStartingBaseline(project, { own: text, root: text });
  return read.kind === "held" ? read.baseline.entries : null;
}

/** HEAD's baseline of the configuration, with the commit it was read at, or why `raise` cannot
 *  start from it. */
type Head =
  | { readonly ok: true; readonly commit: string; readonly baseline: TsconfigBaseline }
  | { readonly ok: false; readonly refusal: Refusal };

/** The text a commit holds, `null` when it holds none. */
const textOf = (committed: BaselineAtBase): string | null =>
  committed.kind === "text" ? committed.text : null;

/** What HEAD holds for the configuration: the root `tsconfig-baseline.json` is read first, a legacy
 *  one being refused whatever the configuration's own file holds. */
function headOf(inputs: RaiseInputs): Effect.Effect<Head> {
  return Effect.gen(function* () {
    const { project } = inputs;
    const file = baselineFileFor(project);
    const atRoot = yield* inputs.baselineAtHead(LEGACY_FILE);
    const root = textOf(atRoot);
    if (isLegacy(root)) {
      return { ok: false, refusal: legacyRefusalAt(HEAD, "raise") };
    }
    const atOwn = file === LEGACY_FILE ? atRoot : yield* inputs.baselineAtHead(file);
    const read = readStartingBaseline(project, { own: textOf(atOwn), root }, ` at \`${HEAD}\``);
    if (read.kind === "refused") {
      return { ok: false, refusal: read.refusal };
    }
    return read.kind === "held" && atOwn.kind === "text"
      ? { ok: true, commit: atOwn.commit, baseline: read.baseline }
      : { ok: false, refusal: noBaseline(file, project) };
  });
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

/** The write of the configuration's own file holding `entries`, at 0.3.0. */
const ownWrite = (
  project: string,
  entries: readonly TsconfigEntry[],
): Decision["writes"][number] => ({
  file: baselineFileFor(project),
  kind: "baseline",
  text: holdline.write("tsconfig-baseline", {
    config: project,
    entries: entries.map(({ option, reason }) => ({ option, reason })),
  }),
});

/** Decides `raise`: the answer, and the raised file's text when the working copy is HEAD's. */
export function raise(inputs: RaiseInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const { project } = inputs;
    const read = yield* readConfig(inputs, "raise");
    if (!read.ok) {
      return refused("raise", project, read.refusal);
    }
    const head = yield* headOf(inputs);
    if (!head.ok) {
      return refused("raise", project, head.refusal);
    }
    const reason = inputs.reason ?? DEBT;
    const { raised, added, gone } = raiseOf(head.baseline, read, { project, reason });
    const file = baselineFileFor(project);
    const working = workingEntries(yield* inputs.baselineText(file), project);
    const copy = workingCopyOf(
      { working, head: head.baseline.entries, raised: raised.entries },
      entryText,
    );
    if (copy === "modified") {
      return refused("raise", project, modified(file));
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
      writes: copy === "as-head" ? [ownWrite(project, raised.entries)] : [],
    } satisfies Decision;
  });
}
