// `holdline tsconfig prune`: the configuration's own baseline file committed at the base, held to
// the one committed at HEAD and lowered by the entries that are no longer needed, to overwrite that
// file alone whatever it holds. Every other entry stays with the base's reason, nothing is added, a
// base other than HEAD can only lower the file further, never restore what HEAD no longer accepts,
// and no other configuration's file is written, so prunes of several configurations from one base
// keep every drop, in any order. The working copy of the file is never read, so what was added to it
// since is erased. A legacy `tsconfig-baseline.json` at the base is read as the configuration's
// slice. It refuses, in order, what config.reader.ts refuses (stdin, the named configuration, the
// pipe guard, the version), a tsconfig-baseline.json at HEAD listing several configurations,
// whatever the working copy holds, a base that names no commit, a base without the
// configuration's baseline, a file there it cannot read or that names another configuration, then
// the same for HEAD's.
import { Effect } from "effect";
import { holdline } from "../../contracts/holdline.js";
import type { BaselineAtBase } from "../baseline/index.js";
import { answerWith, refused } from "./answer.logic.js";
import type { Refusal } from "./answer.logic.js";
import { entriesFor, prunedBaseline, sizeOf, staleEntries } from "./baseline.logic.js";
import type { TsconfigBaseline, TsconfigEntry } from "./baseline.logic.js";
import {
  baselineFileFor,
  isLegacy,
  LEGACY_FILE,
  legacyRefusalAt,
  readBaseBaseline,
  readStartingBaseline,
} from "./configBaseline.logic.js";
import type { StateTexts } from "./configBaseline.logic.js";
import { pipeInto, readConfig } from "./config.reader.js";
import type { ConfigInputs, Decision } from "./config.reader.js";
import { looserOptions } from "./effective.logic.js";

/** What `prune` gathers: what every command reads, the base as the call names it, and a baseline
 *  file committed at a ref: the base's, and HEAD's, which caps the result. */
export interface PruneInputs extends ConfigInputs {
  readonly base: string;
  readonly baselineAt: (ref: string, file: string) => Effect.Effect<BaselineAtBase>;
}

/** The commit whose baseline caps what `prune` writes, whatever the base. */
const HEAD = "HEAD";

const writeFirst = (project: string): string =>
  `write it once with \`holdline tsconfig init\` (${pipeInto("init", project)}) and commit it`;

/** Why there is no baseline to start from at `base`. */
function nothingAt(base: string, kind: "missing" | "unresolved", project: string): Refusal {
  const file = baselineFileFor(project);
  return kind === "unresolved"
    ? {
        reason: "base-unresolved",
        message: `the base \`${base}\` names no commit to read ${file} from: name one that holds it, or ${writeFirst(project)}.`,
      }
    : {
        reason: "no-baseline",
        message: `no ${file} committed at \`${base}\` to prune from: ${writeFirst(project)}.`,
      };
}

/** Why there is no baseline at HEAD to cap the result with, the base holding one. */
const nothingAtHead = (base: string, project: string): Refusal => ({
  reason: "no-baseline",
  message: `no ${baselineFileFor(project)} committed at \`${HEAD}\`, which caps what \`prune\` writes: commit one at \`${HEAD}\` first, then prune from \`${base}\`.`,
});

/** The configuration's baseline a commit holds, or why it cannot be used. */
type Committed =
  | { readonly ok: true; readonly baseline: TsconfigBaseline }
  | { readonly ok: false; readonly refusal: Refusal };

/** The text a commit holds, `null` when it holds none. */
const textOf = (committed: BaselineAtBase): string | null =>
  committed.kind === "text" ? committed.text : null;

/** The configuration's baseline committed at `ref`, taken by `readAs` from the texts of its own
 *  file and of the root `tsconfig-baseline.json` at the same commit; `none` says why there is
 *  none. */
function committedAt(
  inputs: PruneInputs,
  {
    ref,
    readAs,
    none,
  }: Readonly<{
    ref: string;
    readAs: (texts: StateTexts) => ReturnType<typeof readBaseBaseline>;
    none: (kind: "missing" | "unresolved") => Refusal;
  }>,
): Effect.Effect<Committed> {
  return Effect.gen(function* () {
    const { project } = inputs;
    const file = baselineFileFor(project);
    const atOwn = yield* inputs.baselineAt(ref, file);
    if (atOwn.kind === "unresolved") {
      return { ok: false, refusal: none("unresolved") };
    }
    const atRoot = file === LEGACY_FILE ? atOwn : yield* inputs.baselineAt(ref, LEGACY_FILE);
    const texts = { own: textOf(atOwn), root: textOf(atRoot) };
    const read = readAs(texts);
    if (read.kind === "refused") {
      return { ok: false, refusal: read.refusal };
    }
    return read.kind === "held"
      ? { ok: true, baseline: read.baseline }
      : { ok: false, refusal: none("missing") };
  });
}

/** The committed baselines `prune` starts from, the base's and HEAD's, or why it cannot: a legacy
 *  `tsconfig-baseline.json` at HEAD is refused before the base is read. */
function startingPoints(inputs: PruneInputs): Effect.Effect<
  | {
      readonly ok: true;
      readonly atBase: TsconfigBaseline;
      readonly atHead: TsconfigBaseline;
    }
  | { readonly ok: false; readonly refusal: Refusal }
> {
  return Effect.gen(function* () {
    const { project, base } = inputs;
    const headRoot = yield* inputs.baselineAt(HEAD, LEGACY_FILE);
    if (isLegacy(textOf(headRoot))) {
      return { ok: false, refusal: legacyRefusalAt(HEAD, "prune") };
    }
    const atBase = yield* committedAt(inputs, {
      ref: base,
      readAs: (texts) => readBaseBaseline(project, texts, base),
      none: (kind) => nothingAt(base, kind, project),
    });
    if (!atBase.ok) {
      return atBase;
    }
    const atHead = yield* committedAt(inputs, {
      ref: HEAD,
      readAs: (texts) => readStartingBaseline(project, texts, ` at \`${HEAD}\``),
      none: () => nothingAtHead(base, project),
    });
    return atHead.ok ? { ok: true, atBase: atBase.baseline, atHead: atHead.baseline } : atHead;
  });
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

/** Decides `prune`: the answer, and the lowered file's text. */
export function prune(inputs: PruneInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const { project, base } = inputs;
    const read = yield* readConfig(inputs, "prune");
    if (!read.ok) {
      return refused("prune", project, read.refusal);
    }
    const from = yield* startingPoints(inputs);
    if (!from.ok) {
      return refused("prune", project, from.refusal);
    }
    const { flags, running, set } = read;
    const own = entriesFor(from.atBase, project);
    const stale = staleEntries(own, looserOptions(flags, running.at), set);
    const { baseline, dropped } = prunedBaseline(from.atBase, from.atHead, {
      config: project,
      stale,
    });
    return {
      answer: answerWith({
        tool: "tsconfig",
        command: "prune",
        config: project,
        typescript: running.version,
        ...(running.newestSet === null ? {} : { newestSet: running.newestSet }),
        looser: [],
        stale: [],
        unreasoned: [],
        baseline: sizeOf(own),
        pruned: { base, dropped },
      }),
      writes: [ownWrite(project, baseline.entries)],
    } satisfies Decision;
  });
}
