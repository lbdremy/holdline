// The rehearsal of a cut and of the next opening, all in the working tree. The opened version is
// frozen, its notes completed and what derives from it regenerated, and the cut's own checks run on
// that state, so that a check which would stop the cut fails now; a change they make outside the
// cut's files is refused as the cut's commit would refuse it. The next minor is then opened and
// checked, so that a test which only holds until the next release fails now too. It makes none of
// the cut's git or notes checks, and commits, tags and pushes nothing. Every path it writes is put
// back as it was, on a tree with uncommitted changes too.
import { readFileSync } from "node:fs";
import path from "node:path";
import { Result } from "effect";
import { readLock } from "../../contracts/testing/history.js";
import { planNext, runChecks, writeOpening } from "./cut.js";
import type { Check, CutOptions, Failure } from "./cut.js";
import { completeNotes, freeze, regenerate } from "./freezing.js";
import { changedOutside, git } from "./run.js";
import { nextMinor, readVersion } from "./versions.js";
import { snapshot } from "./workingTree.js";

/** The checks a rehearsal runs on the opened next version. */
export function openingChecks(): readonly Check[] {
  return ["typecheck", "test"].map((script) => ({
    label: `pnpm ${script}`,
    command: "pnpm",
    args: [script],
  }));
}

/** A rehearsal takes the cut's options, `checks` being the cut's release checks, and its own checks
 *  of the next opening. */
export interface RehearsalOptions extends CutOptions {
  readonly openingChecks: () => readonly Check[];
}

/** The files the release checks changed outside the cut's files. */
interface Outside {
  readonly outside: readonly string[];
}

/** The files a rehearsal of `version` knows it writes, beside the folder `json`. The modules and
 *  definitions an opening moves are named by its plan. */
function writtenFiles(version: string): readonly string[] {
  return [
    "history.lock.json",
    "package.json",
    `docs/releases/${version}.md`,
    `docs/releases/${nextMinor(version)}.md`,
    "holdline.usage.kdl",
    "docs/cli/reference.md",
  ];
}

/** git's status of the working tree, ignored files apart, read without refreshing the index. */
function readStatus({ root, env }: CutOptions): Result.Result<string, Failure> {
  const args = ["--no-optional-locks", "status", "--porcelain", "-z", "--untracked-files=all"];
  const { code, stdout, stderr } = git(root, args, env);
  return code === 0
    ? Result.succeed(stdout)
    : Result.fail({ step: "reading git's status", detail: stderr.trim() });
}

/** Freezes, completes the notes and regenerates, as the cut does. Gives the cut's files. */
function writeCutState(
  { root, env, output, formats, generators }: CutOptions,
  version: string,
): Result.Result<readonly string[], Failure> {
  const lock = readLock(readFileSync(path.join(root, "history.lock.json"), "utf8"));
  if (Result.isFailure(lock)) {
    return Result.fail({ step: "reading history.lock.json", detail: lock.failure });
  }
  const frozen = freeze({ root, formats, lock: lock.success, opened: version });
  if (Result.isFailure(frozen)) {
    return Result.fail({ step: "freezing", detail: frozen.failure });
  }
  output.out(frozen.success.line);
  const notes = completeNotes({ root, opened: version, frozen: frozen.success.frozen });
  if (Result.isFailure(notes)) {
    return Result.fail({ step: "completing the notes", detail: notes.failure });
  }
  const regenerated = regenerate({ root, generators, env });
  if (Result.isFailure(regenerated)) {
    return Result.fail({ step: "regenerating", detail: regenerated.failure });
  }
  output.out(regenerated.success.line);
  return Result.succeed(
    [frozen.success.paths, notes.success.paths, regenerated.success.paths].flat(),
  );
}

/** Writes the cut's state and runs the cut's release checks on it, then refuses what the cut's
 *  commit would refuse: a file changed outside the cut's files. A file git already listed before
 *  anything was written is left alone. */
function rehearseCut(options: CutOptions, version: string): Failure | Outside | null {
  const before = readStatus(options);
  if (Result.isFailure(before)) {
    return before.failure;
  }
  const cutFiles = writeCutState(options, version);
  if (Result.isFailure(cutFiles)) {
    return cutFiles.failure;
  }
  const failed = runChecks(options, version);
  if (failed !== null) {
    return failed;
  }
  const after = readStatus(options);
  if (Result.isFailure(after)) {
    return after.failure;
  }
  const already = new Set(changedOutside(before.success, []));
  const outside = changedOutside(after.success, cutFiles.success).filter(
    (file) => !already.has(file),
  );
  return outside.length > 0 ? { outside } : null;
}

/** Opens the minor after `version` and runs the opening checks on the result. Gives `keep` the files
 *  the opening's plan names, before the opening writes them. */
function rehearseOpening(
  options: RehearsalOptions,
  version: string,
  keep: (files: readonly string[]) => void,
): Failure | null {
  const next = nextMinor(version);
  const step = `the opening of ${next}`;
  // Planned after the freeze, which leaves no stamp of this cycle to restamp.
  const planned = planNext(options, next);
  if (Result.isFailure(planned)) {
    return { step, detail: planned.failure };
  }
  const written = planned.success.writes.map(({ file }) => file);
  keep([...written, ...planned.success.removes]);
  const opened = writeOpening(options, planned.success);
  if (Result.isFailure(opened)) {
    return { step, detail: opened.failure };
  }
  options.output.out(`✓ opened ${next}: ${written.join(", ")}`);
  return runChecks({ ...options, checks: () => options.openingChecks() }, next);
}

/** The line that says what the rehearsal left: the tree as it found it, or the files it could not
 *  put back, those git lists at the end and did not list at the start. */
function leftLine(options: CutOptions, start: string | null): string {
  const end = readStatus(options);
  if (start === null || Result.isFailure(end)) {
    return "✓ put back the files it wrote";
  }
  const already = new Set(changedOutside(start, []));
  const left = changedOutside(end.success, []).filter((file) => !already.has(file));
  return left.length === 0
    ? "✓ working tree as it was"
    : `✓ put back the files it wrote; left in place: ${left.join(", ")}`;
}

/** `pnpm release:cut --rehearse`: rehearses the release of the opened version, puts back what it
 *  wrote, says what a check left in place, and gives the exit code. */
export function rehearse(options: RehearsalOptions): number {
  const { root, output } = options;
  const version = readVersion(root);
  if (Result.isFailure(version)) {
    output.err(`✗ ${version.failure}`);
    return 1;
  }
  output.out(
    `~ rehearsal of ${version.success}: no git check, no notes check, nothing committed, tagged or pushed`,
  );
  const status = readStatus(options);
  const start = Result.isSuccess(status) ? status.success : null;
  const restoreWritten = snapshot(root, writtenFiles(version.success), ["json"]);
  let restorePlanned: (() => void) | undefined;
  let failed: Failure | Outside | null = null;
  try {
    failed =
      rehearseCut(options, version.success) ??
      rehearseOpening(options, version.success, (files) => {
        restorePlanned = snapshot(root, files);
      });
  } finally {
    restorePlanned?.();
    restoreWritten();
    output.out(leftLine(options, start));
  }
  if (failed === null) {
    return 0;
  }
  if ("outside" in failed) {
    const files = failed.outside.join(", ");
    output.err(`✗ the release checks failed: changed outside the cut's files: ${files}`);
    return 1;
  }
  if (failed.detail !== "") {
    output.err(failed.detail);
  }
  output.err(`✗ ${failed.step} failed (output above)`);
  return 1;
}
