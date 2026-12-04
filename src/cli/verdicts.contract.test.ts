// `ok`, the four failure lists and the exit, tied together: the answer the core builds, and the
// verdicts every command picks its exit with.
import { describe, expect, test } from "vitest";
import type { CheckAnswer } from "../contracts/checkAnswer.js";
import { answerWith } from "../core/oxlint/answer.logic.js";
import { verdicts } from "./verdicts.contract.js";

const CLEAN = {
  tool: "oxlint",
  command: "check",
  past: [],
  stale: [],
  unreasoned: [],
  ruleless: [],
} as const;

const KEY = { file: "a.ts", rule: "no-console", kind: "line" };
const COUNTED = { ...KEY, baseline: 1, found: 2 };

function exitOf(answer: CheckAnswer): number {
  if (verdicts[1](answer)) {
    return 1;
  }
  return verdicts[2](answer) ? 2 : 0;
}

describe("ok and the exit, from the lists and the refusal", () => {
  test.each([
    { name: "nothing listed", body: {}, ok: true, exit: 0 },
    { name: "a past count", body: { past: [COUNTED] }, ok: false, exit: 1 },
    { name: "a stale entry", body: { stale: [COUNTED] }, ok: false, exit: 1 },
    { name: "an entry without a reason", body: { unreasoned: [KEY] }, ok: false, exit: 1 },
    {
      name: "a ruleless directive",
      body: { ruleless: [{ file: "a.ts", line: 1, directive: "eslint-disable" }] },
      ok: false,
      exit: 1,
    },
    {
      name: "a refusal",
      body: { refused: { reason: "stdin-empty", message: "m" } },
      ok: false,
      exit: 2,
    },
  ] as const)("$name: ok $ok, exit $exit", ({ body, ok, exit }) => {
    const answer = answerWith({ ...CLEAN, ...body });
    expect(answer.ok).toBe(ok);
    expect(exitOf(answer)).toBe(exit);
  });
});
