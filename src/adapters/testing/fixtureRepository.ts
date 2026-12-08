// A git repository in a temporary folder, for the tests that list, read and write files the way
// holdline does in a project: its files written by path, committed under a fixed identity, and the
// folder removed afterwards. No test writes inside holdline's own repository.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** git's options for a commit made by the tests, whatever the machine's configuration says. */
const IDENTITY = [
  "-c",
  "user.name=holdline",
  "-c",
  "user.email=holdline@example.invalid",
  "-c",
  "commit.gpgsign=false",
];

/** A fixture repository: its folder, and what the tests do in it. */
export interface FixtureRepository {
  readonly dir: string;
  /** Writes each file, by its path from the folder, its folders created. */
  readonly write: (files: Readonly<Record<string, string>>) => void;
  /** Stages every file and commits. */
  readonly commit: (message?: string) => void;
  /** The text of a file, by its path from the folder. */
  readonly read: (file: string) => string;
  /** Removes the folder. */
  readonly remove: () => void;
}

/** Runs git in `cwd` with `args`; a git that fails throws with what it wrote. */
export function git(cwd: string, args: readonly string[]): string {
  const { status, stdout, stderr } = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (status !== 0) {
    throw new Error(`git ${args.join(" ")} ended with ${String(status)}: ${stderr}`);
  }
  return stdout;
}

/** Stages every file of the repository at `cwd` and commits, under a fixed identity. */
export function commitAll(cwd: string, message = "fixture"): void {
  git(cwd, ["add", "--all"]);
  git(cwd, [...IDENTITY, "commit", "--quiet", "--allow-empty", "--message", message]);
}

/** The full hash `ref` names in the repository at `cwd`. */
export function hashOf(cwd: string, ref = "HEAD"): string {
  return git(cwd, ["rev-parse", ref]).trim();
}

/** Points `refs/remotes/origin/main` at `ref`'s commit (HEAD's by default) in the repository at
 *  `cwd`, as a fetch would, so that `--base origin/main` resolves there. */
export function pointOriginMainAt(cwd: string, ref = "HEAD"): void {
  git(cwd, ["update-ref", "refs/remotes/origin/main", hashOf(cwd, ref)]);
}

/** Gives the repository at `cwd` a bare remote `origin` in a temporary folder, pushes its branch
 *  `main` there and fetches, so that `refs/remotes/origin/main` and `.git/FETCH_HEAD` are the ones a
 *  clone has. Returns the remote's folder, which the caller removes. */
export function addRemote(cwd: string): string {
  const remote = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-remote-")));
  git(remote, ["init", "--quiet", "--bare", "--initial-branch=main"]);
  git(cwd, ["remote", "add", "origin", remote]);
  git(cwd, ["push", "--quiet", "origin", "main"]);
  git(cwd, ["fetch", "--quiet", "origin"]);
  return remote;
}

/** A new repository in a temporary folder, on the branch `main`, with no commit. */
export function fixtureRepository(): FixtureRepository {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-repository-")));
  git(dir, ["init", "--quiet", "--initial-branch=main"]);
  return {
    dir,
    write: (files): void => {
      for (const [file, text] of Object.entries(files)) {
        mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
        writeFileSync(path.join(dir, file), text);
      }
    },
    commit: (message = "fixture"): void => {
      commitAll(dir, message);
    },
    read: (file): string => readFileSync(path.join(dir, file), "utf8"),
    remove: (): void => {
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
