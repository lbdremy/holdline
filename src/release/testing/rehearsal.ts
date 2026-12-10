// The rehearsal of a cut and of the next opening: the opened version is frozen, its notes completed,
// what derives from it regenerated and the next minor opened, all in the working tree, so that a
// test which only holds until the next release fails now. It makes none of the cut's git or notes
// checks, and commits, tags and pushes nothing. Every path it writes is put back as it was, on a
// tree with uncommitted changes too.
import { readFileSync } from "node:fs";
import path from "node:path";
import { Result } from "effect";
import { readLock } from "../../contracts/testing/history.js";
import { planNext, runChecks, writeOpening } from "./cut.js";
import type { Check, CutOptions, Failure } from "./cut.js";
import { completeNotes, freeze, regenerate } from "./freezing.js";
import { nextMinor, readVersion } from "./versions.js";
import { snapshot } from "./workingTree.js";

/** The checks a rehearsal runs on the opened next version. */
export function rehearsalChecks(): readonly Check[] {
  return ["typecheck", "test"].map((script) => ({
    label: `pnpm ${script}`,
    command: "pnpm",
    args: [script],
  }));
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

/** Freezes, completes the notes, regenerates, opens the next minor and runs the checks on the
 *  result. Gives `keep` the files the opening's plan names, before the opening writes them. */
function rehearseSteps(
  options: CutOptions,
  version: string,
  keep: (files: readonly string[]) => void,
): Failure | null {
  const { root, env, output, formats, generators } = options;
  const lock = readLock(readFileSync(path.join(root, "history.lock.json"), "utf8"));
  if (Result.isFailure(lock)) {
    return { step: "reading history.lock.json", detail: lock.failure };
  }
  const frozen = freeze({ root, formats, lock: lock.success, opened: version });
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
  output.out(`✓ opened ${next}: ${written.join(", ")}`);
  return runChecks(options, version);
}

/** `pnpm release:cut --rehearse`: rehearses the release of the opened version, leaves the working
 *  tree as it found it, says what it did, and gives the exit code. */
export function rehearse(options: CutOptions): number {
  const { root, output } = options;
  const version = readVersion(root);
  if (Result.isFailure(version)) {
    output.err(`✗ ${version.failure}`);
    return 1;
  }
  output.out(
    `~ rehearsal of ${version.success}: no git check, no notes check, nothing committed, tagged or pushed`,
  );
  const restoreWritten = snapshot(root, writtenFiles(version.success), ["json"]);
  let restorePlanned: (() => void) | undefined;
  let failed: Failure | null = null;
  try {
    failed = rehearseSteps(options, version.success, (files) => {
      restorePlanned = snapshot(root, files);
    });
  } finally {
    restorePlanned?.();
    restoreWritten();
    output.out("✓ working tree as it was");
  }
  if (failed === null) {
    return 0;
  }
  if (failed.detail !== "") {
    output.err(failed.detail);
  }
  output.err(`✗ ${failed.step} failed (output above)`);
  return 1;
}
