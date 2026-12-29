// git, as the commands ask it: whether it answers in the working directory at all; the files of
// that directory it tracks, and the untracked ones it does not ignore, each once, relative to that
// directory with `/` between folders; a baseline of that directory, named by its command, as a
// commit holds it; and the files git renamed since a commit. git is spawned with an argument list and no shell, and never writes the index, a
// ref or a file, nor fetches.
import { spawnSync } from "node:child_process";
import type { SpawnSyncReturns } from "node:child_process";
import process from "node:process";
import { Effect } from "effect";
import type { BaselineAtBase, GitPresence, Renames } from "../../core/baseline/index.js";
import type { Listing } from "../../core/oxlint/index.js";
import { parseRenames } from "./gitRenames.js";

/** git's output may be long in a large repository. */
const MAX_BUFFER = 256 * 1024 * 1024;

/** The environment git is run in: holdline's own, without GIT_DIR when it comes without
 *  GIT_WORK_TREE. git gives the hooks of a worktree GIT_DIR alone, and a git started with it takes
 *  its working directory for the top of the work tree, so a project in a subfolder would be read as
 *  if it were at the top. Without it, git finds the repository from the folder, as it does by hand.
 *  GIT_INDEX_FILE stays: during a commit, it names the index of the commit being made. */
function gitEnvironment(): NodeJS.ProcessEnv {
  if (process.env["GIT_WORK_TREE"] !== undefined) {
    return process.env;
  }
  return Object.fromEntries(Object.entries(process.env).filter(([name]) => name !== "GIT_DIR"));
}

/** git run in `cwd` with `args`. */
const run = (cwd: string, args: readonly string[]): SpawnSyncReturns<string> =>
  spawnSync("git", args, {
    cwd,
    env: gitEnvironment(),
    encoding: "utf8",
    maxBuffer: MAX_BUFFER,
  });

/** The first line git wrote on stderr. */
function whyNot(stderr: string): string {
  const [first = ""] = stderr.trim().split("\n");
  return first === "" ? "git ls-files failed" : first;
}

/** Whether git answers in `cwd`: it runs, and `cwd` is inside a work tree (not only inside a
 *  repository's `.git` folder); or why not, git not running at all being `git-not-found`. */
export const gitPresence = (cwd: string = process.cwd()): Effect.Effect<GitPresence> =>
  Effect.sync((): GitPresence => {
    const { status, stdout, error } = run(cwd, ["rev-parse", "--is-inside-work-tree"]);
    if (error !== undefined) {
      return { kind: "absent", cause: "git-not-found" };
    }
    return status === 0 && stdout.trim() === "true"
      ? { kind: "present" }
      : { kind: "absent", cause: "not-a-repository" };
  });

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

/** A full commit hash: 40 or 64 lowercase hexadecimal characters. */
const FULL_HASH = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u;

/** The baseline `file` of `cwd` in the commit `ref` names: its text, missing at that commit, or no
 *  such commit, each with the full hash the ref resolved to. The ref follows `--end-of-options`, so one spelled like an option is never read as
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
    const hash = commit.stdout.trim();
    if (commit.status !== 0 || !FULL_HASH.test(hash)) {
      return { kind: "unresolved" };
    }
    const shown = run(cwd, ["show", `${hash}:./${file}`]);
    return shown.status === 0
      ? { kind: "text", commit: hash, text: shown.stdout }
      : { kind: "missing", commit: hash };
  });

/** The files git renamed between the commit `commit` (a resolved hash) and the working tree, for
 *  the files it tracks, staged or committed, with paths relative to `cwd`; or why it could not list
 *  them. A move git does not see yet (not added) is not one. It asks `diff-index`, the plumbing,
 *  which never writes the index: `git diff` rewrites it when a file's stat data is stale but its
 *  content is not, whatever `--no-optional-locks` says (git 2.41). */
export const renamesSince = (commit: string, cwd: string = process.cwd()): Effect.Effect<Renames> =>
  Effect.sync((): Renames => {
    const { status, stdout, stderr, error } = run(cwd, [
      "--no-optional-locks",
      "diff-index",
      "--name-status",
      "-z",
      "-M",
      "--diff-filter=R",
      "--relative",
      "--no-ext-diff",
      commit,
      "--",
    ]);
    if (error !== undefined) {
      return { ok: false, message: error.message };
    }
    if (status !== 0) {
      return { ok: false, message: whyNot(stderr) };
    }
    return parseRenames(stdout);
  });
