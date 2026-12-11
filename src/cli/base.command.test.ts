// The base a `check` or `prune` reads, decided before its use case runs: the preflight that
// requires `--base` only where git answers, and the base each command's run reads, or its refusal.
import { Cause, Effect, Exit, Option } from "effect";
import { describe, expect, test } from "vitest";
import type { PreflightCall } from "../commands/contract/index.js";
import type { GitPresence } from "../core/baseline/index.js";
import { basePreflight, checkBase, headBase, pruneBase } from "./base.command.js";

const PRESENT: GitPresence = { kind: "present" };
const NO_REPOSITORY: GitPresence = { kind: "absent", cause: "not-a-repository" };
const NOT_FOUND: GitPresence = { kind: "absent", cause: "git-not-found" };

const HINT = "Run `holdline --help` for usage.";
const REQUIRED = "error: required option '--base <ref>' not specified";

/** A call of `holdline <words>` giving `options`. */
const callOf = (words: readonly string[], options: readonly string[] = []): PreflightCall => ({
  words,
  options: Object.fromEntries(options.map((option) => [option, true])),
  env: {},
  input: {},
  document: undefined,
});

/** What the preflight answers for `call` where git is `git`: its value, or its refusal's text and
 *  exit. */
function preflightOf(git: GitPresence, call: PreflightCall): unknown {
  const exit = Effect.runSyncExit(basePreflight(() => Effect.succeed(git), HINT)(call));
  if (Exit.isSuccess(exit)) {
    return exit.value;
  }
  const failure = Option.getOrUndefined(Cause.findErrorOption(exit.cause));
  return failure === undefined ? "defect" : { text: failure.text, exit: failure.exit };
}

describe("basePreflight", () => {
  test.each(["check", "prune"])("refuses %s without --base with 64 where git answers", (word) => {
    expect(preflightOf(PRESENT, callOf(["knip", word]))).toStrictEqual({
      text: `${REQUIRED}\n${HINT}`,
      exit: 64,
    });
  });

  test("writes no hint under --json, which the runner writes as a refused line", () => {
    expect(preflightOf(PRESENT, callOf(["oxlint", "check"], ["json"]))).toStrictEqual({
      text: REQUIRED,
      exit: 64,
    });
  });

  test("answers what git said for a call that gives --base, for init, and where git is absent", () => {
    expect(preflightOf(PRESENT, callOf(["tsconfig", "check"], ["base"]))).toStrictEqual(PRESENT);
    expect(preflightOf(PRESENT, callOf(["tsconfig", "init"]))).toStrictEqual(PRESENT);
    expect(preflightOf(NOT_FOUND, callOf(["tsconfig", "check"]))).toStrictEqual(NOT_FOUND);
    expect(preflightOf(NO_REPOSITORY, callOf(["knip", "prune"]))).toStrictEqual(NO_REPOSITORY);
  });
});

describe("raise takes no --base", () => {
  test("passes the preflight without --base where git answers, and where it does not", () => {
    expect(preflightOf(PRESENT, callOf(["oxlint", "raise"]))).toStrictEqual(PRESENT);
    expect(preflightOf(PRESENT, callOf(["oxlint", "raise"], ["json"]))).toStrictEqual(PRESENT);
    expect(preflightOf(NO_REPOSITORY, callOf(["oxlint", "raise"]))).toStrictEqual(NO_REPOSITORY);
  });
});

describe("headBase", () => {
  test("lets the call run where git answers, or where no preflight ran", () => {
    expect(headBase(PRESENT)).toStrictEqual({ ok: true, base: null });
    expect(headBase()).toStrictEqual({ ok: true, base: null });
  });

  test("refuses no-git where git does not answer, naming the cause", () => {
    expect(headBase(NO_REPOSITORY)).toStrictEqual({
      ok: false,
      refusal: {
        reason: "no-git",
        message: "`raise` reads the baseline committed at HEAD: not a git repository",
      },
    });
    expect(headBase(NOT_FOUND)).toStrictEqual({
      ok: false,
      refusal: {
        reason: "no-git",
        message: "`raise` reads the baseline committed at HEAD: git not found",
      },
    });
  });
});

describe("checkBase", () => {
  test("is the ref where git answers, or where no preflight ran", () => {
    expect(Effect.runSync(checkBase(PRESENT, "origin/main"))).toStrictEqual({
      ok: true,
      base: "origin/main",
    });
    expect(Effect.runSync(checkBase(undefined, "HEAD"))).toStrictEqual({ ok: true, base: "HEAD" });
  });

  test("is none, with why, without git and without --base", () => {
    expect(Effect.runSync(checkBase(NOT_FOUND))).toStrictEqual({
      ok: true,
      base: { none: "git-not-found" },
    });
  });

  test("refuses a --base named where git does not answer, naming the ref and the cause", () => {
    expect(Effect.runSync(checkBase(NO_REPOSITORY, "origin/main"))).toStrictEqual({
      ok: false,
      refusal: { reason: "no-git", message: "--base `origin/main`: not a git repository" },
    });
  });

  test("is a defect without --base where git answers, which the preflight never lets through", () => {
    expect(Exit.isFailure(Effect.runSyncExit(checkBase(PRESENT)))).toBe(true);
  });
});

describe("pruneBase", () => {
  test("is the ref where git answers", () => {
    expect(Effect.runSync(pruneBase(PRESENT, "HEAD"))).toStrictEqual({ ok: true, base: "HEAD" });
  });

  test("refuses where git does not answer, --base given or not", () => {
    expect(Effect.runSync(pruneBase(NOT_FOUND, "HEAD"))).toStrictEqual({
      ok: false,
      refusal: { reason: "no-git", message: "--base `HEAD`: git not found" },
    });
    expect(Effect.runSync(pruneBase(NO_REPOSITORY))).toStrictEqual({
      ok: false,
      refusal: {
        reason: "no-git",
        message:
          "`prune` reads the baselines committed at the base and at HEAD: not a git repository",
      },
    });
  });

  test("is a defect without --base where git answers", () => {
    expect(Exit.isFailure(Effect.runSyncExit(pruneBase(PRESENT)))).toBe(true);
  });
});
