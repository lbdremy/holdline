// Whether a cut may start: HEAD on `main`, a clean tree, `main` level with `origin/main`, the opened
// version tagged neither here nor on `origin`, git able to sign, and the version's notes written.
// Each refusal names its condition. Nothing here changes a file, a commit or a tag; the only trace
// is the probe signature, an object no ref names, which git's gc removes.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { Result } from "effect";
import { readLock } from "../../contracts/testing/history.js";
import type { git } from "./run.js";
import { readVersion } from "./versions.js";

/** git, run in the repository under the cut's environment. */
export type Git = (args: readonly string[]) => ReturnType<typeof git>;

/** The repository a cut starts from: its opened version, its commit, and its lock. */
interface Start {
  readonly version: string;
  readonly commit: string;
  readonly lock: Result.Result.Success<ReturnType<typeof readLock>>;
}

/** The first line of what git said. */
export function firstLine(text: string): string {
  return text.trim().split("\n")[0] ?? "";
}

function branchRefusal(inRepository: Git): string | null {
  const branch = inRepository(["symbolic-ref", "--quiet", "--short", "HEAD"]).stdout.trim();
  const where = branch === "" ? "detached" : `on ${branch}`;
  return branch === "main" ? null : `HEAD is ${where}, not on main: cut from main`;
}

function cleanRefusal(inRepository: Git): string | null {
  const { code, stdout, stderr } = inRepository(["status", "--porcelain"]);
  if (code !== 0) {
    return `git cannot read the status: ${firstLine(stderr)}`;
  }
  const files = stdout.split("\n").filter((line) => line.length > 3);
  const named = files.map((line) => line.slice(3)).join(", ");
  return files.length === 0 ? null : `uncommitted changes (${named}): commit or discard them first`;
}

/** Fetches `origin`'s refs, never its tags, which would add local tags. */
function levelRefusal(inRepository: Git): string | null {
  const fetched = inRepository(["fetch", "--no-tags", "--quiet", "origin"]);
  if (fetched.code !== 0) {
    return `git fetch origin failed: ${firstLine(fetched.stderr)}`;
  }
  const counted = inRepository(["rev-list", "--left-right", "--count", "main...origin/main"]);
  if (counted.code !== 0) {
    return `git cannot compare main with origin/main: ${firstLine(counted.stderr)}`;
  }
  const [ahead = "", behind = ""] = counted.stdout.trim().split(/\s+/u);
  return ahead === "0" && behind === "0"
    ? null
    : `main is not level with origin/main (${ahead} ahead, ${behind} behind): bring it level first`;
}

function tagRefusal(inRepository: Git, version: string): string | null {
  const tag = `v${version}`;
  if (inRepository(["rev-parse", "--quiet", "--verify", `refs/tags/${tag}`]).code === 0) {
    return `${tag} is already tagged locally`;
  }
  const remote = inRepository(["ls-remote", "--tags", "origin", `refs/tags/${tag}`]);
  if (remote.code !== 0) {
    return `git cannot list origin's tags: ${firstLine(remote.stderr)}`;
  }
  return remote.stdout.trim() === "" ? null : `${tag} is already tagged on origin`;
}

/** Signs a throwaway commit object, which no ref names, to learn whether git can sign. */
function signRefusal(inRepository: Git): string | null {
  const { code, stderr } = inRepository(["commit-tree", "-S", "-m", "probe", "HEAD^{tree}"]);
  return code === 0 ? null : `git cannot sign a tag: ${firstLine(stderr)}`;
}

function notesRefusal(root: string, version: string): string | null {
  const notes = `docs/releases/${version}.md`;
  const file = path.join(root, notes);
  const ask = `write what ${version} changes for a user`;
  if (!existsSync(file)) {
    return `${notes} is missing: ${ask}`;
  }
  const [, ...body] = readFileSync(file, "utf8").trim().split("\n");
  return body.join("\n").trim() === "" ? `${notes} holds only its title: ${ask}` : null;
}

/** The repository's state when it is releasable, each check said on `out`; or why it is not. */
export function readiness(
  { root, out }: { readonly root: string; readonly out: (line: string) => void },
  inRepository: Git,
): Result.Result<Start, string> {
  const version = readVersion(root);
  if (Result.isFailure(version)) {
    return Result.fail(version.failure);
  }
  const opened = version.success;
  const refusal =
    branchRefusal(inRepository) ??
    cleanRefusal(inRepository) ??
    levelRefusal(inRepository) ??
    tagRefusal(inRepository, opened) ??
    signRefusal(inRepository);
  if (refusal !== null) {
    return Result.fail(refusal);
  }
  out(`✓ on main, clean, level with origin/main; v${opened} is not tagged; tags can be signed`);
  const notes = notesRefusal(root, opened);
  if (notes !== null) {
    return Result.fail(notes);
  }
  const lockFile = path.join(root, "history.lock.json");
  const lock = readLock(existsSync(lockFile) ? readFileSync(lockFile, "utf8") : "");
  if (Result.isFailure(lock)) {
    return Result.fail(`history.lock.json: ${lock.failure}`);
  }
  out(`✓ notes: docs/releases/${opened}.md`);
  const commit = inRepository(["rev-parse", "HEAD"]).stdout.trim();
  return Result.succeed({ version: opened, commit, lock: lock.success });
}
