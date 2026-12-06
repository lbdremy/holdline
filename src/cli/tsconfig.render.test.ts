// What the tsconfig commands print without `--json`: the passing line, the failing lists in one set
// of columns, the newest set named, and nothing on stdout for a refusal, whose sentence is a note.
import { describe, expect, test } from "vitest";
import type { TsconfigAnswer } from "../contracts/tsconfigAnswer.js";
import { renderTsconfigAnswer, tsconfigRefusalNote } from "./tsconfig.render.js";

const PASSED: TsconfigAnswer = {
  tool: "tsconfig",
  command: "check",
  ok: true,
  config: "tsconfig.json",
  typescript: "7.0.2",
  looser: [],
  stale: [],
  unreasoned: [],
  baseline: { entries: 2, debt: 1 },
};

describe("renderTsconfigAnswer", () => {
  test("names the configuration, the version, its exceptions and their debt when it passes", () => {
    expect(renderTsconfigAnswer(PASSED)).toBe(
      "✓ tsconfig.json: at the strictest for TypeScript 7.0.2 (2 exceptions, 1 debt)",
    );
    expect(renderTsconfigAnswer({ ...PASSED, baseline: { entries: 1, debt: 0 } })).toBe(
      "✓ tsconfig.json: at the strictest for TypeScript 7.0.2 (1 exception, 0 debt)",
    );
  });

  test("lists the looser options, the stale entries and the unreasoned ones in one set of columns", () => {
    const answer: TsconfigAnswer = {
      ...PASSED,
      ok: false,
      config: "tsconfig.test.json",
      looser: [
        { option: "noUnusedLocals", value: false, strictest: true },
        { option: "allowUnreachableCode", value: null, strictest: false },
        { option: "isolatedDeclarations", value: false, strictest: true },
      ],
      stale: [{ option: "skipLibCheck", reason: "debt" }],
      unreasoned: [{ option: "erasableSyntaxOnly" }],
    };
    expect(renderTsconfigAnswer(answer)).toBe(
      [
        "✗ looser than the strictest for TypeScript 7.0.2",
        "  tsconfig.test.json  noUnusedLocals        false  strictest: true",
        "  tsconfig.test.json  allowUnreachableCode  unset  strictest: false",
        "  tsconfig.test.json  isolatedDeclarations  false  strictest: true (declarations are emitted)",
        "✗ no longer needed — run `holdline tsconfig prune`",
        "  tsconfig.test.json  skipLibCheck",
        "✗ without a reason",
        "  tsconfig.test.json  erasableSyntaxOnly",
      ].join("\n"),
    );
  });

  test("names the newest set a newer TypeScript is held to", () => {
    const answer: TsconfigAnswer = {
      ...PASSED,
      ok: false,
      typescript: "9.0.0",
      newestSet: "7.0",
      looser: [{ option: "erasableSyntaxOnly", value: false, strictest: true }],
    };
    expect(renderTsconfigAnswer(answer).split("\n")[0]).toBe(
      "✗ looser than the strictest for TypeScript 9.0.0 (the set of TypeScript 7.0, the newest holdline ships)",
    );
  });

  test("prints nothing on stdout for a refusal, and its sentence as the note", () => {
    const answer: TsconfigAnswer = {
      ...PASSED,
      ok: false,
      refused: { reason: "stdin-empty", message: "no configuration on stdin" },
    };
    expect(renderTsconfigAnswer(answer)).toBe("");
    expect(tsconfigRefusalNote(answer)).toBe("✗ no configuration on stdin");
    expect(tsconfigRefusalNote(PASSED)).toBe("");
  });
});
