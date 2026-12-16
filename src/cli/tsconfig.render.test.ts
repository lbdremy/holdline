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

  describe("an init that wrote", () => {
    const { baseline: _checked, ...unchecked } = PASSED;
    const wrote = (
      written: Pick<NonNullable<TsconfigAnswer["written"]>, "added" | "accepted">,
    ): TsconfigAnswer => ({
      ...unchecked,
      command: "init",
      written: {
        file: "tsconfig-baseline.json",
        ...written,
        entries: written.accepted.length,
        debt: written.accepted.length,
      },
    });

    test("names what it added, the baseline it wrote with each entry, and what to do next", () => {
      const answer = wrote({
        added: ["noUnusedLocals", "erasableSyntaxOnly"],
        accepted: ["skipLibCheck", "noEmit"],
      });
      expect(renderTsconfigAnswer(answer)).toBe(
        [
          "✓ tsconfig.json: added noUnusedLocals, erasableSyntaxOnly (TypeScript 7.0.2)",
          "✓ wrote tsconfig-baseline.json: tsconfig.json with 2 exceptions, each with the reason `debt`",
          "  skipLibCheck",
          "  noEmit",
          "  Run `tsc` and fix what the added options reveal.",
        ].join("\n"),
      );
    });

    test("says there is nothing to add, and asks nothing of the person, when it added nothing", () => {
      const answer = wrote({ added: [], accepted: ["skipLibCheck"] });
      expect(renderTsconfigAnswer(answer).split("\n")).toStrictEqual([
        "✓ tsconfig.json: nothing to add (TypeScript 7.0.2)",
        "✓ wrote tsconfig-baseline.json: tsconfig.json with 1 exception, each with the reason `debt`",
        "  skipLibCheck",
      ]);
    });

    test("names no reason for a baseline written without an entry", () => {
      const answer = wrote({ added: ["noUnusedLocals"], accepted: [] });
      expect(renderTsconfigAnswer(answer).split("\n")).toStrictEqual([
        "✓ tsconfig.json: added noUnusedLocals (TypeScript 7.0.2)",
        "✓ wrote tsconfig-baseline.json: tsconfig.json with 0 exceptions",
        "  Run `tsc` and fix what the added options reveal.",
      ]);
    });
  });

  describe("a prune that wrote", () => {
    const { baseline: _checked, ...unchecked } = PASSED;
    const pruned = (
      dropped: readonly { readonly option: string; readonly reason: string }[],
    ): TsconfigAnswer => ({
      ...unchecked,
      command: "prune",
      pruned: { base: "main", dropped },
    });

    test("names the base and the dropped entries, one row each", () => {
      expect(
        renderTsconfigAnswer(
          pruned([
            { option: "skipLibCheck", reason: "x" },
            { option: "noEmit", reason: "y" },
          ]),
        ).split("\n"),
      ).toStrictEqual([
        "✓ pruned tsconfig-baseline.json from main: tsconfig.json, 2 dropped",
        "  tsconfig.json  skipLibCheck",
        "  tsconfig.json  noEmit",
      ]);
    });

    test("says 0 dropped, with no row", () => {
      expect(renderTsconfigAnswer(pruned([]))).toBe(
        "✓ pruned tsconfig-baseline.json from main: tsconfig.json, 0 dropped",
      );
    });

    test("names the configuration's own file", () => {
      expect(renderTsconfigAnswer({ ...pruned([]), config: "packages/a/tsconfig.json" })).toBe(
        "✓ pruned packages/a/tsconfig-baseline.json from main: packages/a/tsconfig.json, 0 dropped",
      );
    });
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

describe("renderTsconfigAnswer, a raise", () => {
  const { baseline: _checked, ...unchecked } = PASSED;
  const raised = (added: readonly string[], gone: readonly string[]): TsconfigAnswer => ({
    ...unchecked,
    command: "raise",
    raised: {
      from: { ref: "HEAD", commit: "3f2a1c9000000000000000000000000000000000" },
      reason: "debt",
      added: added.map((option) => ({ option, reason: "debt" })),
      gone: gone.map((option) => ({ option, reason: "debt" })),
    },
  });

  test("prints the header, the rows, the warning and the command that commits the file", () => {
    expect(
      renderTsconfigAnswer(raised(["noUncheckedSideEffectImports"], ["skipLibCheck"])).split("\n"),
    ).toStrictEqual([
      "✓ raised tsconfig-baseline.json from HEAD (3f2a1c9): tsconfig.json, 1 added, with the reason `debt`",
      "  tsconfig.json  noUncheckedSideEffectImports  new",
      "! no longer needed, kept: `prune` drops them once the raise is on the base",
      "  tsconfig.json  skipLibCheck",
      "→ format tsconfig-baseline.json as the project does; `check --base` reports the raise as grown until it lands on the base",
      "  git commit -m 'chore(tsconfig): raise tsconfig-baseline.json, 1 added' -- tsconfig-baseline.json",
    ]);
  });

  test("names the configuration's own file in the header and the commit line", () => {
    const answer = {
      ...raised(["noUncheckedSideEffectImports"], []),
      config: "tsconfig.test.json",
    };
    expect(renderTsconfigAnswer(answer).split("\n")).toStrictEqual([
      "✓ raised tsconfig.test-baseline.json from HEAD (3f2a1c9): tsconfig.test.json, 1 added, with the reason `debt`",
      "  tsconfig.test.json  noUncheckedSideEffectImports  new",
      "→ format tsconfig.test-baseline.json as the project does; `check --base` reports the raise as grown until it lands on the base",
      "  git commit -m 'chore(tsconfig): raise tsconfig.test-baseline.json, 1 added' -- tsconfig.test-baseline.json",
    ]);
  });

  test("says nothing was raised, with no warning and no command", () => {
    expect(renderTsconfigAnswer(raised([], []))).toBe(
      "✓ nothing past tsconfig-baseline.json at HEAD (3f2a1c9): nothing raised",
    );
  });
});

describe("renderTsconfigAnswer, growth since the base", () => {
  const base = { ref: "origin/main", commit: "0123456789abcdef0123456789abcdef01234567" };

  test("ends the passing line with what it compared with", () => {
    expect(renderTsconfigAnswer({ ...PASSED, base, grownConfigs: [], grown: [] })).toBe(
      "✓ tsconfig.json: at the strictest for TypeScript 7.0.2 (2 exceptions, 1 debt), nothing grown since origin/main (0123456)",
    );
  });

  test("names the base on a last line when the check fails and nothing grew", () => {
    const answer: TsconfigAnswer = {
      ...PASSED,
      ok: false,
      base,
      grownConfigs: [],
      grown: [],
      unreasoned: [{ option: "skipLibCheck" }],
    };
    expect(renderTsconfigAnswer(answer)).toBe(
      [
        "✗ without a reason",
        "  tsconfig.json  skipLibCheck",
        "✓ nothing grown since origin/main (0123456)",
      ].join("\n"),
    );
  });

  test("ends with the line that says why it compared with no base, pass or fail", () => {
    expect(renderTsconfigAnswer({ ...PASSED, noBase: "not-a-repository" })).toBe(
      [
        "✓ tsconfig.json: at the strictest for TypeScript 7.0.2 (2 exceptions, 1 debt)",
        "– not compared with a base: not a git repository",
      ].join("\n"),
    );
    const answer: TsconfigAnswer = {
      ...PASSED,
      ok: false,
      noBase: "git-not-found",
      unreasoned: [{ option: "skipLibCheck" }],
    };
    expect(renderTsconfigAnswer(answer)).toBe(
      [
        "✗ without a reason",
        "  tsconfig.json  skipLibCheck",
        "– not compared with a base: git not found",
      ].join("\n"),
    );
  });

  test("lists the new configurations first, then the entries, under one heading", () => {
    const answer: TsconfigAnswer = {
      ...PASSED,
      ok: false,
      base,
      grownConfigs: ["tsconfig.test.json"],
      grown: [
        { config: "tsconfig.json", option: "skipLibCheck", growth: "debt-relabelled" },
        { config: "tsconfig.test.json", option: "noUnusedLocals", growth: "new-entry" },
      ],
    };
    expect(renderTsconfigAnswer(answer)).toBe(
      [
        "✗ grown since origin/main (0123456) — only the maintainer raises the baseline",
        "  tsconfig.test.json                  new configuration",
        "  tsconfig.json       skipLibCheck    debt → exception",
        "  tsconfig.test.json  noUnusedLocals  new",
      ].join("\n"),
    );
  });
});
