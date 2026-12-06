// git, as the commands ask it: the files of the working directory it tracks, and the untracked
// ones it does not ignore, each once, relative to that directory with `/` between folders; and a
// baseline of that directory, named by its command, as a commit holds it. git is spawned with an
// argument list and no shell.
import { spawnSync } from "node:child_process";
import type { SpawnSyncReturns } from "node:child_process";
import process from "node:process";
import { Effect } from "effect";
import type { BaselineAtBase } from "../../core/baseline/index.js";
import type { Listing } from "../../core/oxlint/index.js";

/** git's output may be long in a large repository. */
const MAX_BUFFER = 256 * 1024 * 1024;

/** git run in `cwd` with `args`. */
const run = (cwd: string, args: readonly string[]): SpawnSyncReturns<string> =>
  spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: MAX_BUFFER });

/** The first line git wrote on stderr. */
function whyNot(stderr: string): string {
  const [first = ""] = stderr.trim().split("\n");
  return first === "" ? "git ls-files failed" : first;
}

/** The files git tracks and the untracked ones it does not ignore, in `cwd`, in order, or why it
 *  cannot list them (`cwd` is not in a repository or does not exist, git is not installed). */
export const gitFiles = (cwd: string): Effect.Effect<Listing> =>
  Effect.sync((): Listing => {
    const { status, stdout, stderr, error } = run(cwd, [
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
    ]);
    // git did not run: stdout and stderr hold nothing then.
    if (error !== undefined) {
      return { ok: false, message: error.message };
    }
    if (status !== 0) {
      return { ok: false, message: whyNot(stderr) };
    }
    const files = new Set(stdout.split("\0").filter((file) => file !== ""));
    return { ok: true, files: [...files].toSorted() };
  });

/** The baseline `file` of `cwd` in the commit `ref` names: its text, missing at that commit, or no
 *  such commit. The ref follows `--end-of-options`, so one spelled like an option is never read as
 *  one, and only the commit it resolves to is read. The path is relative to `cwd`, so a project in
 *  a subfolder of its repository reads its own baseline. */
export const baselineAt = (
  ref: string,
  file: string,
  cwd: string = process.cwd(),
): Effect.Effect<BaselineAtBase> =>
  Effect.sync((): BaselineAtBase => {
    const commit = run(cwd, [
      "rev-parse",
      "--verify",
      "--quiet",
      "--end-of-options",
      `${ref}^{commit}`,
    ]);
    if (commit.status !== 0) {
      return { kind: "unresolved" };
    }
    const shown = run(cwd, ["show", `${commit.stdout.trim()}:./${file}`]);
    return shown.status === 0 ? { kind: "text", text: shown.stdout } : { kind: "missing" };
  });
