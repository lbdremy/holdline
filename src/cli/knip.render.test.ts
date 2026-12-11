// The text of a Knip answer: the line of a baseline written, and a refusal's sentence, the hints of
// a `config-hints` refusal aligned on the widest type.
import { describe, expect, test } from "vitest";
import type { KnipAnswer } from "../contracts/knipAnswer.js";
import { knipRefusalNote, renderKnipAnswer } from "./knip.render.js";

const EMPTY = { past: [], stale: [], unreasoned: [], hints: [] };

const written = (entries: number): KnipAnswer => ({
  tool: "knip",
  command: "init",
  ok: true,
  ...EMPTY,
  written: { file: "knip-baseline.json", entries, debt: entries },
});

const refusedFor = (
  refused: NonNullable<KnipAnswer["refused"]>,
  hints: KnipAnswer["hints"] = [],
): KnipAnswer => ({
  tool: "knip",
  command: "init",
  ok: false,
  refused,
  ...EMPTY,
  hints,
});

describe("renderKnipAnswer", () => {
  test("writes the line of a baseline written, its entries counted", () => {
    expect(renderKnipAnswer(written(12))).toBe(
      "✓ wrote knip-baseline.json: 12 entries, each with the reason `debt`",
    );
    expect(renderKnipAnswer(written(1))).toBe(
      "✓ wrote knip-baseline.json: 1 entry, each with the reason `debt`",
    );
  });

  test("writes nothing on stdout for a refused run", () => {
    expect(renderKnipAnswer(refusedFor({ reason: "baseline-exists", message: "exists" }))).toBe("");
  });
});

describe("renderKnipAnswer for check", () => {
  const checked = (body: Partial<KnipAnswer>): KnipAnswer => ({
    tool: "knip",
    command: "check",
    ok: false,
    ...EMPTY,
    baseline: { entries: 3, debt: 2 },
    ...body,
  });

  test("writes the pass line with the entries and the debt", () => {
    expect(renderKnipAnswer(checked({ ok: true }))).toBe(
      "✓ knip: nothing past the baseline (3 entries, 2 debt)",
    );
  });

  const base = { ref: "origin/main", commit: "0123456789abcdef0123456789abcdef01234567" };

  test("names the base on the pass line", () => {
    expect(renderKnipAnswer(checked({ ok: true, base }))).toBe(
      "✓ knip: nothing past the baseline (3 entries, 2 debt), nothing grown since origin/main (0123456)",
    );
  });

  test("lists what grew under its heading, one aligned row each", () => {
    const answer = checked({
      base,
      grown: [
        { file: "src/legacy.ts", type: "exports", name: "parseLegacy", growth: "debt-relabelled" },
        { file: "src/legacy.ts", type: "exports", name: "runLegacy", growth: "new-entry" },
      ],
    });
    expect(renderKnipAnswer(answer)).toBe(
      [
        "✗ grown since origin/main (0123456) — only the maintainer raises the baseline",
        "  src/legacy.ts  exports  parseLegacy  debt → exception",
        "  src/legacy.ts  exports  runLegacy    new",
      ].join("\n"),
    );
  });

  test("names the base on a last line when the check fails and nothing grew", () => {
    const answer = checked({
      base,
      grown: [],
      past: [{ file: "src/new.ts", type: "exports", name: "a" }],
    });
    expect(renderKnipAnswer(answer)).toBe(
      [
        "✗ past the baseline",
        "  src/new.ts  exports  a",
        "✓ nothing grown since origin/main (0123456)",
      ].join("\n"),
    );
  });

  test("ends with the line that says why it compared with no base, pass or fail", () => {
    expect(renderKnipAnswer(checked({ ok: true, noBase: "not-a-repository" }))).toBe(
      [
        "✓ knip: nothing past the baseline (3 entries, 2 debt)",
        "– not compared with a base: not a git repository",
      ].join("\n"),
    );
    const answer = checked({
      noBase: "git-not-found",
      past: [{ file: "src/new.ts", type: "exports", name: "a" }],
    });
    expect(renderKnipAnswer(answer)).toBe(
      [
        "✗ past the baseline",
        "  src/new.ts  exports  a",
        "– not compared with a base: git not found",
      ].join("\n"),
    );
  });

  test("ends the row of a renamed file with renamed from and its old path", () => {
    const answer = checked({
      base,
      grown: [
        {
          file: "src/load.ts",
          type: "exports",
          name: "a",
          growth: "debt-relabelled",
          renamedFrom: "src/read.ts",
        },
        { file: "src/load.ts", type: "exports", name: "b", growth: "new-entry" },
      ],
    });
    expect(renderKnipAnswer(answer)).toBe(
      [
        "✗ grown since origin/main (0123456) — only the maintainer raises the baseline",
        "  src/load.ts  exports  a  debt → exception, renamed from src/read.ts",
        "  src/load.ts  exports  b  new",
      ].join("\n"),
    );
  });

  test("lists past, stale and unreasoned in shared columns, then the hints in their own", () => {
    const answer = checked({
      past: [{ file: "src/new.ts", type: "exports", name: "a" }],
      stale: [{ file: "package.json", type: "devDependencies", name: "vitest", reason: "debt" }],
      unreasoned: [{ file: "src/old.ts", type: "types", name: "T" }],
      hints: [
        { type: "entry-empty", identifier: "src/nope.ts" },
        { type: "ignore", identifier: "x" },
      ],
    });
    expect(renderKnipAnswer(answer)).toBe(
      [
        "✗ past the baseline",
        "  src/new.ts    exports          a",
        "✗ no longer found — run `holdline knip prune`",
        "  package.json  devDependencies  vitest",
        "✗ without a reason",
        "  src/old.ts    types            T",
        "✗ a configuration hint — fix Knip's configuration",
        "  entry-empty  src/nope.ts",
        "  ignore       x",
      ].join("\n"),
    );
  });
});

describe("renderKnipAnswer for prune", () => {
  const pruned = (dropped: NonNullable<KnipAnswer["pruned"]>["dropped"]): KnipAnswer => ({
    tool: "knip",
    command: "prune",
    ok: true,
    ...EMPTY,
    baseline: { entries: 3, debt: 2 },
    pruned: { base: "main", dropped },
  });

  test("writes the pruned line, then the dropped entries in aligned rows", () => {
    expect(
      renderKnipAnswer(
        pruned([
          { file: "src/a.ts", type: "exports", name: "a", reason: "debt" },
          { file: "package.json", type: "devDependencies", name: "vitest", reason: "why" },
        ]),
      ),
    ).toBe(
      [
        "✓ pruned knip-baseline.json from main: 2 dropped",
        "  src/a.ts      exports          a",
        "  package.json  devDependencies  vitest",
      ].join("\n"),
    );
  });

  test("writes only the pruned line when nothing was dropped", () => {
    expect(renderKnipAnswer(pruned([]))).toBe("✓ pruned knip-baseline.json from main: 0 dropped");
  });
});

describe("renderKnipAnswer for raise", () => {
  const raisedWith = (
    added: NonNullable<KnipAnswer["raised"]>["added"],
    gone: NonNullable<KnipAnswer["raised"]>["gone"],
  ): KnipAnswer => ({
    tool: "knip",
    command: "raise",
    ok: true,
    ...EMPTY,
    raised: {
      from: { ref: "HEAD", commit: "3f2a1c9000000000000000000000000000000000" },
      reason: "debt",
      added,
      gone,
    },
  });

  const GONE = {
    file: "src/legacy/old.ts",
    type: "files",
    name: "src/legacy/old.ts",
    reason: "debt",
  };

  const WARNING =
    "! no longer found, kept: a type renamed or turned off? `prune` drops them once the raise is on the base";

  test("writes the header, the added rows, the warning and the commit line", () => {
    const answer = raisedWith(
      [
        { file: "package.json", type: "dependencies", name: "left-pad", reason: "debt" },
        { file: "src/cli/run.ts", type: "exports", name: "runLegacy", reason: "debt" },
      ],
      [GONE],
    );
    expect(renderKnipAnswer(answer)).toBe(
      [
        "✓ raised knip-baseline.json from HEAD (3f2a1c9): 2 added, with the reason `debt`",
        "  package.json       dependencies  left-pad           new",
        "  src/cli/run.ts     exports       runLegacy          new",
        WARNING,
        "  src/legacy/old.ts  files         src/legacy/old.ts",
        "→ format knip-baseline.json as the project does; `check --base` reports the raise as grown until it lands on the base",
        "  git commit -m 'chore(knip): raise knip-baseline.json, 2 added' -- knip-baseline.json",
      ].join("\n"),
    );
  });

  test("with nothing added, says so, names the gone entry and offers no commit", () => {
    expect(renderKnipAnswer(raisedWith([], [GONE]))).toBe(
      [
        "✓ nothing past knip-baseline.json at HEAD (3f2a1c9): nothing raised",
        WARNING,
        "  src/legacy/old.ts  files  src/legacy/old.ts",
      ].join("\n"),
    );
  });
});

describe("knipRefusalNote", () => {
  test("is the refusal's sentence", () => {
    expect(knipRefusalNote(refusedFor({ reason: "not-json", message: "stdin is not JSON" }))).toBe(
      "✗ stdin is not JSON",
    );
  });

  test("lists a hint refusal's hints in aligned rows, then what to fix", () => {
    const answer = refusedFor(
      { reason: "config-hints", message: "Knip gave a configuration hint." },
      [
        { type: "entry-empty", identifier: "src/nope.ts" },
        { type: "entry-redundant", identifier: "src/index.ts" },
      ],
    );
    expect(knipRefusalNote(answer)).toBe(
      [
        "✗ Knip gave a configuration hint.",
        "  entry-empty      src/nope.ts",
        "  entry-redundant  src/index.ts",
        "  Fix Knip's configuration, then run `holdline knip init` again.",
      ].join("\n"),
    );
  });

  test("is nothing for a run that was not refused", () => {
    expect(knipRefusalNote(written(0))).toBe("");
  });
});
