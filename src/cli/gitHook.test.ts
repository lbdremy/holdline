// holdline run by a git hook, in a worktree, from the project's subfolder: git gives such a hook
// GIT_DIR and no GIT_WORK_TREE, and every git started with those takes its own folder for the top
// of the work tree. The hook is a real one, run by `git commit`, and answers as a call by hand does.
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import {
  commitAll,
  fixtureRepository,
  git,
  hashOf,
} from "../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../adapters/testing/fixtureRepository.js";
import { HOLDLINE, runHoldline } from "./testing/runHoldline.js";
import { LOOSE } from "./testing/tsconfigCalls.js";
import { entry, ownBaselineOf, resolvedOf } from "./testing/tsconfigProject.js";

const CHECK = ["tsconfig", "check", "--typescript", "7.0.2", "--base", "base"];
const HELD = ownBaselineOf("tsconfig.json", [entry("skipLibCheck")]);
const EMPTY = ownBaselineOf("tsconfig.json");
const RESOLVED = resolvedOf(LOOSE);

let repository: FixtureRepository;

beforeEach(() => {
  repository = fixtureRepository();
});

afterEach(() => {
  repository.remove();
});

const quoted = (word: string): string => `'${word}'`;

/** Commits `files`, names that commit `base`, and answers a worktree of it. */
function worktreeOf(files: Readonly<Record<string, string>>): string {
  repository.write({
    ".gitignore": "worktree\nanswer.txt\n",
    "app/tsconfig.json": RESOLVED,
    "app/resolved.json": RESOLVED,
  });
  repository.write(files);
  repository.commit();
  git(repository.dir, ["branch", "base"]);
  const worktree = path.join(repository.dir, "worktree");
  git(repository.dir, ["worktree", "add", "--quiet", "-b", "work", worktree]);
  return worktree;
}

/** Commits what `worktree` holds with a `pre-commit` hook that runs the check in `app/`. Answers
 *  what the hook's environment said of GIT_DIR, then what the check wrote and its exit code. */
function checkedByHook(worktree: string): string {
  const hooks = path.join(repository.dir, ".git/hooks");
  mkdirSync(hooks, { recursive: true });
  const hook = path.join(hooks, "pre-commit");
  const check = [...HOLDLINE, ...CHECK].map((word) => quoted(word)).join(" ");
  const script = [
    "#!/bin/sh",
    "cd app",
    'echo GIT_DIR $(test -n "$GIT_DIR" && echo set) > answer.txt',
    `${check} < resolved.json >> answer.txt 2>&1`,
    'echo "code $?" >> answer.txt',
  ];
  writeFileSync(hook, `${script.join("\n")}\n`);
  chmodSync(hook, 0o755);
  commitAll(worktree);
  return readFileSync(path.join(worktree, "app/answer.txt"), "utf8");
}

/** The same check run by hand in `app/`, in the form `checkedByHook` answers. */
function checkedByHand(worktree: string): string {
  const cwd = path.join(worktree, "app");
  const { code, stdout, stderr } = runHoldline(CHECK, { cwd, input: RESOLVED });
  return `GIT_DIR set\n${stdout}${stderr}code ${String(code)}\n`;
}

describe("a check run by the hook of a worktree, in a subfolder", () => {
  test("reads the baseline that the base holds in the subfolder", () => {
    const worktree = worktreeOf({ "app/tsconfig-baseline.json": HELD });
    const short = hashOf(repository.dir, "base").slice(0, 7);
    const answer = checkedByHook(worktree);
    expect(answer).toContain(`nothing grown since base (${short})`);
    expect(answer).toContain("code 0");
    expect(answer).toBe(checkedByHand(worktree));
  });

  test("never reads the file of the same name at the top of the repository", () => {
    const worktree = worktreeOf({
      "app/tsconfig-baseline.json": EMPTY,
      "tsconfig-baseline.json": HELD,
    });
    writeFileSync(path.join(worktree, "app/tsconfig-baseline.json"), HELD);
    const answer = checkedByHook(worktree);
    expect(answer).toContain("skipLibCheck");
    expect(answer).toContain("code 1");
    expect(answer).toBe(checkedByHand(worktree));
  });
});
