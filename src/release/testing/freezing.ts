// The steps a release cut takes in the working tree, and the rehearsal with it: every format stamped
// with the opened version is locked at its module's digest, the release notes name those new stamps,
// and what derives from the shapes and the commands is regenerated. No step runs git: each reports
// the paths it wrote, from the root, for its caller to stage or to restore.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Result } from "effect";
import { compareStamps, stampUrl } from "../../contracts/stamp.js";
import { digestOf, frozenModulePath } from "../../contracts/testing/history.js";
import { runEach } from "./run.js";
import type { Command, RunOptions } from "./run.js";

const LOCK = "history.lock.json";

/** What the generators write: `json` is a folder. */
const GENERATED = ["json", "holdline.usage.kdl", "docs/cli/reference.md"] as const;

/** A written format and its current stamp. */
interface Format {
  readonly name: string;
  readonly stamp: string;
}

interface HistoryLock {
  readonly formats: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

/** A format the cut locked, and the highest stamp the lock recorded for it before: `undefined` for a
 *  new format. */
interface Frozen extends Format {
  readonly previous: string | undefined;
}

/** What a step did: its line of the cut's output, and the paths it wrote. */
interface Step {
  readonly line: string;
  readonly paths: readonly string[];
}

/** The formats the cut of `opened` freezes: those whose current stamp is `opened` and which `lock`
 *  does not record at it, in the order given. */
export function cycleStamps({
  formats,
  lock,
  opened,
}: {
  readonly formats: readonly Format[];
  readonly lock: HistoryLock;
  readonly opened: string;
}): readonly Format[] {
  return formats.filter(
    ({ name, stamp }) => stamp === opened && lock.formats[name]?.[stamp] === undefined,
  );
}

/** The highest of `stamps`, or `undefined` when there is none. */
function highestOf(stamps: readonly string[]): string | undefined {
  let highest: string | undefined;
  for (const stamp of stamps) {
    if (highest === undefined || compareStamps(stamp, highest) > 0) {
      highest = stamp;
    }
  }
  return highest;
}

/** The lines of the notes'`## Formats` section, one per frozen format. */
export function formatsSection(frozen: readonly Frozen[]): readonly string[] {
  return frozen.map(({ name, stamp, previous }) => {
    const url = stampUrl(name, stamp);
    return previous === undefined
      ? `- \`${name}\` is new, stamped ${stamp}: ${url}.`
      : `- \`${name}\` is stamped ${stamp}: ${url}. A file stamped ${previous} is still read, upgraded in memory; a holdline before ${stamp} refuses a file stamped ${stamp}.`;
  });
}

/** Locks every format of the cycle at its module's digest, after the stamps the lock already records
 *  for it, every one of which stays as it was. Refuses, writing nothing, when a module is
 *  missing. */
export function freeze(input: {
  readonly root: string;
  readonly formats: readonly Format[];
  readonly lock: HistoryLock;
  readonly opened: string;
}): Result.Result<Step & { readonly frozen: readonly Frozen[] }, string> {
  const { root, lock } = input;
  const stamps = cycleStamps(input);
  if (stamps.length === 0) {
    const line = "✓ froze nothing: every format is locked";
    return Result.succeed({ frozen: [], line, paths: [] });
  }
  const formats = { ...lock.formats };
  const frozen: Frozen[] = [];
  for (const { name, stamp } of stamps) {
    const module = frozenModulePath(name, stamp);
    const file = path.join(root, module);
    if (!existsSync(file)) {
      return Result.fail(`${name}: ${module} does not exist`);
    }
    frozen.push({ name, stamp, previous: highestOf(Object.keys(formats[name] ?? {})) });
    formats[name] = { ...formats[name], [stamp]: digestOf(readFileSync(file, "utf8")) };
  }
  writeFileSync(path.join(root, LOCK), `${JSON.stringify({ formats }, null, 2)}\n`);
  const named = frozen.map(({ name, stamp }) => `${name} ${stamp}`).join(", ");
  return Result.succeed({ frozen, line: `✓ froze ${named} in ${LOCK}`, paths: [LOCK] });
}

/** Appends the `## Formats` section to the notes of `opened`, after every line they hold. Leaves them
 *  as they are when nothing was frozen. */
export function completeNotes({
  root,
  opened,
  frozen,
}: {
  readonly root: string;
  readonly opened: string;
  readonly frozen: readonly Frozen[];
}): Result.Result<Pick<Step, "paths">, string> {
  if (frozen.length === 0) {
    return Result.succeed({ paths: [] });
  }
  const notes = `docs/releases/${opened}.md`;
  const file = path.join(root, notes);
  if (!existsSync(file)) {
    return Result.fail(`${notes} does not exist`);
  }
  const text = readFileSync(file, "utf8");
  const end = text.endsWith("\n") ? "" : "\n";
  const section = formatsSection(frozen).join("\n");
  writeFileSync(file, `${text}${end}\n## Formats\n\n${section}\n`);
  return Result.succeed({ paths: [notes] });
}

/** Runs the generators in order, stopping at the first that fails, which the failure names. */
export function regenerate({
  root,
  generators,
  env,
}: {
  readonly root: string;
  readonly generators: readonly Command[];
  /** The environment of every generator, by default this one's. */
  readonly env?: RunOptions["env"];
}): Result.Result<Step, string> {
  const options = env === undefined ? { cwd: root } : { cwd: root, env };
  const failed = runEach(generators, options);
  if (failed !== null) {
    return Result.fail(failed);
  }
  const line = "✓ regenerated json/, holdline.usage.kdl, docs/cli/reference.md";
  return Result.succeed({ line, paths: GENERATED });
}
