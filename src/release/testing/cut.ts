// A release cut: from a releasable `main` with written notes, the opened version is frozen, its notes
// completed and what derives from it regenerated; every check the release workflow runs then runs on
// the result. Only then is it committed, tagged with a signature and pushed with its tag in one atomic
// push, and the next minor opened. Any failure before the push returns the repository to the commit
// and the clean tree it started from, so that a refused cut commits, tags and pushes nothing.
import { Result } from "effect";
import { completeNotes, freeze, regenerate } from "./freezing.js";
import { applyOpening, planOnRepository } from "./opening.js";
import { firstLine, readiness } from "./readiness.js";
import type { Git } from "./readiness.js";
import { git, run } from "./run.js";
import type { Command, RunOptions } from "./run.js";
import { nextMinor } from "./versions.js";

/** A check of the release, and the name the cut gives it. */
export interface Check extends Command {
  readonly label: string;
}

/** The checks the release workflow runs before it publishes `version`, in its order. */
export function releaseChecks(version: string): readonly Check[] {
  const pnpm = (script: string): Check => ({
    label: `pnpm ${script}`,
    command: "pnpm",
    args: [script],
  });
  return [
    {
      label: `preflight v${version}`,
      command: "bash",
      args: ["scripts/release/preflight.sh", `v${version}`],
    },
    pnpm("check:full"),
    pnpm("audit:security"),
    pnpm("site:build"),
    pnpm("build"),
    { label: "package verification", command: "bash", args: ["scripts/package/verify.sh"] },
  ];
}

/** Where the cut's lines go: each call is one line, or the output of a failed step. */
interface Output {
  readonly out: (line: string) => void;
  readonly err: (line: string) => void;
}

export interface CutOptions {
  readonly root: string;
  /** The environment of every process the cut runs, by default this one's. */
  readonly env?: NonNullable<RunOptions["env"]>;
  /** The written formats and their current stamps. */
  readonly formats: readonly { readonly name: string; readonly stamp: string }[];
  readonly generators: readonly Command[];
  readonly checks: (version: string) => readonly Check[];
  /** `inherit` streams each check's output; `pipe` captures it, printed when the check fails. */
  readonly stdio: NonNullable<RunOptions["stdio"]>;
  readonly output: Output;
}

/** A step that failed, and what it printed. */
export interface Failure {
  readonly step: string;
  readonly detail: string;
}

type Start = Result.Result.Success<ReturnType<typeof readiness>>;

/** The paths `git status --porcelain` lists in `stdout` whose working-tree side is changed. */
function unstaged(stdout: string): readonly string[] {
  return stdout
    .split("\n")
    .filter((line) => line.length > 3 && line.charAt(1) !== " ")
    .map((line) => line.slice(3));
}

/** Runs each check in order, stopping at the first that fails. */
export function runChecks(
  { root, env, stdio, checks, output }: CutOptions,
  version: string,
): Failure | null {
  const list = checks(version);
  const options = env === undefined ? { cwd: root, stdio } : { cwd: root, stdio, env };
  for (const { label, command, args } of list) {
    const { code, stdout, stderr } = run(command, args, options);
    if (code !== 0) {
      return { step: label, detail: `${stdout}${stderr}`.trim() };
    }
  }
  output.out(`✓ ${list.map(({ label }) => label.replace(/^pnpm /u, "")).join(", ")}`);
  return null;
}

/** Stages exactly `paths`, refusing when anything else changed, and commits with `message`. */
function commitExactly(
  inRepository: Git,
  paths: readonly string[],
  message: string,
): Failure | null {
  const step = `the commit "${message}"`;
  const added = inRepository(["add", "--", ...paths]);
  if (added.code !== 0) {
    return { step, detail: added.stderr.trim() };
  }
  const others = unstaged(inRepository(["status", "--porcelain", "--untracked-files=all"]).stdout);
  if (others.length > 0) {
    return { step, detail: `changed outside the cut's files: ${others.join(", ")}` };
  }
  // A cut that freezes nothing and regenerates the same files still releases its commit.
  const committed = inRepository(["commit", "--quiet", "--allow-empty", "-m", message]);
  const detail = `${committed.stdout}${committed.stderr}`.trim();
  return committed.code === 0 ? null : { step, detail };
}

/** Freezes, completes the notes, regenerates, checks, commits and tags. */
function prepare(options: CutOptions, inRepository: Git, { version, lock }: Start): Failure | null {
  const { root, env, output, formats, generators } = options;
  const frozen = freeze({ root, formats, lock, opened: version });
  if (Result.isFailure(frozen)) {
    return { step: "freezing", detail: frozen.failure };
  }
  output.out(frozen.success.line);
  const notes = completeNotes({ root, opened: version, frozen: frozen.success.frozen });
  if (Result.isFailure(notes)) {
    return { step: "completing the notes", detail: notes.failure };
  }
  const regenerated = regenerate({ root, generators, env });
  if (Result.isFailure(regenerated)) {
    return { step: "regenerating", detail: regenerated.failure };
  }
  output.out(regenerated.success.line);
  const paths = [frozen.success.paths, notes.success.paths, regenerated.success.paths].flat();
  const failed =
    runChecks(options, version) ?? commitExactly(inRepository, paths, `release: ${version}`);
  if (failed !== null) {
    return failed;
  }
  const tagged = inRepository(["tag", "-s", "-m", `holdline ${version}`, `v${version}`]);
  if (tagged.code !== 0) {
    return { step: `the tag v${version}`, detail: tagged.stderr.trim() };
  }
  output.out(`✓ committed "release: ${version}", tagged v${version} (signed)`);
  return null;
}

/** Returns to `commit` with a clean tree, first deleting `tag` when it exists. Gives `null`, or
 *  why it could not. The tree was clean when the cut started, so this restores it exactly. */
function rollBack(inRepository: Git, commit: string, tag?: string): string | null {
  const tagged =
    tag !== undefined &&
    inRepository(["rev-parse", "--quiet", "--verify", `refs/tags/${tag}`]).code === 0;
  const steps = [
    ...(tagged ? [["tag", "--delete", tag]] : []),
    ["reset", "--quiet", "--hard", commit],
    ["clean", "--quiet", "-fd"],
  ];
  for (const args of steps) {
    const { code, stderr } = inRepository(args);
    if (code !== 0) {
      return `git ${args.join(" ")} failed: ${firstLine(stderr)}`;
    }
  }
  return null;
}

/** Runs `body`, an exception being the failure of `step`. */
function guarded(step: string, body: () => Failure | null): Failure | null {
  try {
    return body();
  } catch (error) {
    return { step, detail: error instanceof Error ? error.message : String(error) };
  }
}

/** The reason git gives for a refused push: its first rejection, or its last line. */
function refusalOf(stderr: string): string {
  const lines = stderr
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  const rejected = lines.find((line) => line.startsWith("!"));
  return (rejected ?? lines.at(-1) ?? "").replace(/^!\s*/u, "");
}

/** The opening of `next` once its predecessor is released, or rehearsed as released. */
export function planNext(
  { root, env, formats }: CutOptions,
  next: string,
): ReturnType<typeof planOnRepository> {
  const request = { root, env, version: next, formats, generators: [], previousReleased: true };
  return planOnRepository(request);
}

/** Writes a planned opening and regenerates what derives from it. Gives the generated paths. */
export function writeOpening(
  { root, env, generators }: CutOptions,
  plan: Parameters<typeof applyOpening>[0],
): Result.Result<readonly string[], string> {
  const applied = applyOpening(plan);
  if (Result.isFailure(applied)) {
    return Result.fail(applied.failure);
  }
  return Result.map(regenerate({ root, generators, env }), ({ paths }) => paths);
}

/** Writes the opening of `next` and commits it, without pushing. No stamp is restamped: the cut has
 *  just locked every one. */
function commitOpening(options: CutOptions, inRepository: Git, next: string): Failure | null {
  const step = `the opening of ${next}`;
  const planned = planNext(options, next);
  if (Result.isFailure(planned)) {
    return { step, detail: planned.failure };
  }
  const generated = writeOpening(options, planned.success);
  if (Result.isFailure(generated)) {
    return { step, detail: generated.failure };
  }
  const written = planned.success.writes.map(({ file }) => file);
  const paths = [written, planned.success.removes, generated.success].flat();
  const failed = commitExactly(inRepository, paths, `release: open ${next}`);
  if (failed === null) {
    options.output.out(`✓ opened ${next}: ${written.join(", ")}`);
  }
  return failed;
}

/** Opens the minor after the released `version`, commits and pushes it. When it cannot, returns to
 *  the release commit and names the command that completes the opening. */
function openNext(options: CutOptions, inRepository: Git, version: string): number {
  const { output } = options;
  const next = nextMinor(version);
  const released = inRepository(["rev-parse", "HEAD"]).stdout.trim();
  const opened = guarded(`the opening of ${next}`, () =>
    commitOpening(options, inRepository, next),
  );
  const pushed =
    opened === null ? inRepository(["push", "--quiet", "origin", "refs/heads/main"]) : undefined;
  if (pushed?.code === 0) {
    output.out("✓ pushed main");
    return 0;
  }
  const failure = opened ?? {
    step: `the push of the opening of ${next}`,
    detail: pushed === undefined ? "" : pushed.stderr.trim(),
  };
  if (failure.detail !== "") {
    output.err(failure.detail);
  }
  const undone = rollBack(inRepository, released);
  const back = undone === null ? "" : `, and so did the rollback: ${undone}`;
  output.err(`✗ ${failure.step} failed (output above)${back}`);
  output.err(
    `✗ the release is out (v${version} is pushed), but ${next} is not opened: open ${next} with \`pnpm release:open ${next}\` and commit it in a pull request`,
  );
  return 1;
}

/** `pnpm release:cut`: releases the opened version, says what it did, and gives the exit code. */
export function cut(options: CutOptions): number {
  const { root, env, output } = options;
  const inRepository: Git = (args) => git(root, args, env);
  const ready = readiness({ root, out: output.out }, inRepository);
  if (Result.isFailure(ready)) {
    output.err(`✗ ${ready.failure}`);
    return 1;
  }
  const { version, commit } = ready.success;
  const tag = `v${version}`;
  const failed = guarded("the cut", () => prepare(options, inRepository, ready.success));
  if (failed !== null) {
    if (failed.detail !== "") {
      output.err(failed.detail);
    }
    const undone = rollBack(inRepository, commit, tag);
    output.err(
      undone === null
        ? `✗ ${failed.step} failed (output above): nothing committed, tagged or pushed; the working tree is as it was`
        : `✗ ${failed.step} failed (output above), and so did the rollback: ${undone}; return with git reset --hard ${commit}`,
    );
    return 1;
  }
  const atomic = ["push", "--atomic", "--quiet", "origin", "refs/heads/main", `refs/tags/${tag}`];
  const pushed = inRepository(atomic);
  if (pushed.code !== 0) {
    output.err(pushed.stderr.trim());
    const undone = rollBack(inRepository, commit, tag);
    const back = undone === null ? "" : `; the rollback failed: ${undone}`;
    output.err(
      `✗ the push of main and ${tag} was refused: ${refusalOf(pushed.stderr)}; nothing reached origin${back}`,
    );
    return 1;
  }
  output.out(`✓ pushed main and ${tag}: the release workflow publishes ${version}`);
  return openNext(options, inRepository, version);
}
