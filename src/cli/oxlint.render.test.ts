// The text of an answer: its columns aligned on the widest cell.
import { expect, test } from "vitest";
import type { CheckAnswer } from "../contracts/checkAnswer.js";
import { renderAnswer } from "./oxlint.render.js";

const BASE = { ref: "origin/main", commit: "3f2a1c9e7b0d4a51c2f8e6d93b7a0c1e5f4d2b88" };

/** A check's answer with nothing failing, that read `baseline` and compared with `BASE`. */
const checked = (body: Partial<CheckAnswer>): CheckAnswer => ({
  tool: "oxlint",
  command: "check",
  ok: true,
  past: [],
  stale: [],
  unreasoned: [],
  ruleless: [],
  baseline: { entries: 42, debt: 30 },
  base: BASE,
  ...body,
});

test("says on the passing line that nothing grew since the base, with its short commit", () => {
  expect(renderAnswer(checked({ grown: [] }), "oxlint-baseline.json")).toBe(
    "✓ oxlint: nothing past the baseline (42 entries, 30 debt), nothing grown since origin/main (3f2a1c9)",
  );
});

test("lists what grew under its heading, its rows aligned, after every other failure", () => {
  const grown = [
    {
      file: "src/cli/run.ts",
      rule: "no-console",
      kind: "line",
      growth: "new-entry",
      base: 0,
      count: 1,
    },
    {
      file: "src/core/parse.ts",
      rule: "typescript/no-explicit-any",
      kind: "diagnostic",
      growth: "higher-count",
      base: 2,
      count: 3,
    },
    {
      file: "src/legacy/old.ts",
      rule: "unicorn/no-process-exit",
      kind: "line",
      growth: "debt-relabelled",
      base: 1,
      count: 1,
    },
  ] as const;
  const ruleless = [{ file: "a.ts", line: 3, directive: "eslint-disable" }];
  expect(renderAnswer(checked({ ok: false, grown, ruleless }), "oxlint-baseline.json")).toBe(
    [
      "✗ a directive that names no rule",
      "  a.ts:3  eslint-disable",
      "✗ grown since origin/main (3f2a1c9) — only the maintainer raises the baseline",
      "  src/cli/run.ts     no-console                  line        0 → 1, new",
      "  src/core/parse.ts  typescript/no-explicit-any  diagnostic  2 → 3",
      "  src/legacy/old.ts  unicorn/no-process-exit     line        debt → exception",
    ].join("\n"),
  );
});

test("names the base on a last line when the check fails and nothing grew", () => {
  const past = [
    { file: "src/a.ts", rule: "no-console", kind: "line", baseline: 1, found: 2 },
  ] as const;
  expect(renderAnswer(checked({ ok: false, past, grown: [] }), "oxlint-baseline.json")).toBe(
    [
      "✗ past the baseline",
      "  src/a.ts  no-console  line  1 → 2",
      "✓ nothing grown since origin/main (3f2a1c9)",
    ].join("\n"),
  );
});

test("ends with the line that says why it compared with no base, pass or fail", () => {
  const { base: _none, ...unbased } = checked({ noBase: "not-a-repository" });
  expect(renderAnswer(unbased, "oxlint-baseline.json")).toBe(
    [
      "✓ oxlint: nothing past the baseline (42 entries, 30 debt)",
      "– not compared with a base: not a git repository",
    ].join("\n"),
  );
  const ruleless = [{ file: "a.ts", line: 3, directive: "eslint-disable" }];
  expect(
    renderAnswer(
      { ...unbased, ok: false, ruleless, noBase: "git-not-found" },
      "oxlint-baseline.json",
    ),
  ).toBe(
    [
      "✗ a directive that names no rule",
      "  a.ts:3  eslint-disable",
      "– not compared with a base: git not found",
    ].join("\n"),
  );
});

test("ends the row of a renamed file with renamed from and its old path", () => {
  const grown = [
    {
      file: "src/load.ts",
      rule: "no-console",
      kind: "line",
      growth: "higher-count",
      base: 2,
      count: 3,
      renamedFrom: "src/read.ts",
    },
    {
      file: "src/load.ts",
      rule: "no-eval",
      kind: "line",
      growth: "debt-relabelled",
      base: 1,
      count: 1,
      renamedFrom: "src/read.ts",
    },
  ] as const;
  expect(renderAnswer(checked({ ok: false, grown }), "oxlint-baseline.json")).toBe(
    [
      "✗ grown since origin/main (3f2a1c9) — only the maintainer raises the baseline",
      "  src/load.ts  no-console  line  2 → 3, renamed from src/read.ts",
      "  src/load.ts  no-eval     line  debt → exception, renamed from src/read.ts",
    ].join("\n"),
  );
});

test("aligns the columns of the lines under a heading", () => {
  expect(
    renderAnswer(
      {
        tool: "oxlint",
        command: "init",
        ok: false,
        past: [],
        stale: [],
        unreasoned: [],
        ruleless: [
          { file: "a.ts", line: 3, directive: "eslint-disable" },
          { file: "src/long.ts", line: 14, directive: "oxlint-disable-next-line" },
        ],
      },
      "oxlint-baseline.json",
    ),
  ).toBe(
    [
      "✗ a directive that names no rule",
      "  a.ts:3          eslint-disable",
      "  src/long.ts:14  oxlint-disable-next-line",
    ].join("\n"),
  );
});

type Raised = NonNullable<CheckAnswer["raised"]>;

/** A raise's answer from HEAD at `BASE.commit`, with `lists` of `raised`. */
const raisedAnswer = (
  lists: Partial<Pick<Raised, "added" | "raised" | "gone">>,
  body: Partial<CheckAnswer> = {},
  reason = "debt",
): CheckAnswer => ({
  tool: "oxlint",
  command: "raise",
  ok: true,
  past: [],
  stale: [],
  unreasoned: [],
  ruleless: [],
  raised: {
    from: { ref: "HEAD", commit: BASE.commit },
    reason,
    added: [],
    raised: [],
    gone: [],
    ...lists,
  },
  ...body,
});

/** A row of a raise: its file, rule and kind, its count at HEAD and the count found. */
const row = (
  [file, rule, kind]: readonly [string, string, string],
  baseline: number,
  found: number,
): Raised["raised"][number] => ({ file, rule, kind, baseline, found });

/** A row a raise added, with the reason the raised baseline gives it. */
const addedRow = (
  key: readonly [string, string, string],
  found: number,
  reason = "debt",
): Raised["added"][number] => ({ ...row(key, 0, found), reason });

const GONE = [row(["src/legacy/old.ts", "unicorn/no-process-exit", "line"], 1, 0)];
const GONE_HEADING =
  "! no longer found, kept: a rule renamed or turned off? `prune` drops them once the raise is on the base";
const FORMAT_LINE =
  "→ format oxlint-baseline.json as the project does; `check --base` reports the raise as grown until it lands on the base";

test("prints a raise as the spec's surface does: header, merged rows, warning, closing lines", () => {
  const answer = raisedAnswer({
    added: [
      addedRow(["src/cli/run.ts", "no-console", "line"], 1),
      addedRow(["src/core/io.ts", "unicorn/prefer-node-protocol", "diagnostic"], 4),
    ],
    raised: [row(["src/core/parse.ts", "typescript/no-explicit-any", "diagnostic"], 2, 3)],
    gone: GONE,
  });
  expect(renderAnswer(answer, "oxlint-baseline.json")).toBe(
    [
      "✓ raised oxlint-baseline.json from HEAD (3f2a1c9): 2 added, 1 raised, the added with the reason `debt`",
      "  src/cli/run.ts     no-console                    line        0 → 1, new",
      "  src/core/io.ts     unicorn/prefer-node-protocol  diagnostic  0 → 4, new",
      "  src/core/parse.ts  typescript/no-explicit-any    diagnostic  2 → 3",
      GONE_HEADING,
      "  src/legacy/old.ts  unicorn/no-process-exit       line        1 → 0",
      FORMAT_LINE,
      "  git commit -m 'chore(oxlint): raise oxlint-baseline.json, 2 added, 1 raised' -- oxlint-baseline.json",
    ].join("\n"),
  );
});

test("orders added and raised rows together by file, rule and kind, and names 0 raised", () => {
  const answer = raisedAnswer(
    {
      added: [addedRow(["b.ts", "r", "line"], 1, "It's turned on")],
      raised: [row(["a.ts", "r", "line"], 1, 2), row(["c.ts", "r", "line"], 1, 3)],
    },
    {},
    "It's turned on",
  );
  expect(renderAnswer(answer, "oxlint-baseline.json").split("\n")).toStrictEqual([
    "✓ raised oxlint-baseline.json from HEAD (3f2a1c9): 1 added, 2 raised, the added with the reason `It's turned on`",
    "  a.ts  r  line  1 → 2",
    "  b.ts  r  line  0 → 1, new",
    "  c.ts  r  line  1 → 3",
    FORMAT_LINE,
    "  git commit -m 'chore(oxlint): raise oxlint-baseline.json, 1 added, 2 raised' -- oxlint-baseline.json",
  ]);
});

test("quotes the commit's subject for the shell, each quote closed, escaped and reopened", () => {
  const added = raisedAnswer({ added: [addedRow(["b.ts", "r", "line"], 1)] });
  expect(renderAnswer(added, "o'b.json").split("\n").at(-1)).toBe(
    String.raw`  git commit -m 'chore(oxlint): raise o'\''b.json, 1 added, 0 raised' -- o'b.json`,
  );
});

test("says nothing was raised, lists the gone entries, and prints no closing line", () => {
  expect(renderAnswer(raisedAnswer({ gone: GONE }), "oxlint-baseline.json")).toBe(
    [
      "✓ nothing past oxlint-baseline.json at HEAD (3f2a1c9): nothing raised",
      GONE_HEADING,
      "  src/legacy/old.ts  unicorn/no-process-exit  line  1 → 0",
    ].join("\n"),
  );
  expect(renderAnswer(raisedAnswer({}), "oxlint-baseline.json")).toBe(
    "✓ nothing past oxlint-baseline.json at HEAD (3f2a1c9): nothing raised",
  );
});

test("names no reason in a header that added nothing", () => {
  const answer = raisedAnswer({ raised: [row(["a.ts", "r", "line"], 1, 2)] });
  expect(renderAnswer(answer, "oxlint-baseline.json").split("\n")[0]).toBe(
    "✓ raised oxlint-baseline.json from HEAD (3f2a1c9): 0 added, 1 raised",
  );
});

test("counts the added entries by reason when some carry their directives' own", () => {
  const header = (reasons: readonly [string, string]): string | undefined =>
    renderAnswer(
      raisedAnswer({
        added: [
          addedRow(["a.ts", "r", "line"], 1, reasons[0]),
          addedRow(["b.ts", "r", "line"], 1, reasons[1]),
        ],
      }),
      "oxlint-baseline.json",
    ).split("\n")[0];
  expect(header(["debt", "prints the usage"])).toBe(
    "✓ raised oxlint-baseline.json from HEAD (3f2a1c9): 2 added, 0 raised, the added: 1 with the reason `debt`, 1 with their directives' own",
  );
  expect(header(["prints the usage", "legacy entry point"])).toBe(
    "✓ raised oxlint-baseline.json from HEAD (3f2a1c9): 2 added, 0 raised, the added 2 with their directives' own",
  );
});

test("names a ruleless directive and offers no commit, and prints nothing when refused", () => {
  const ruleless = [{ file: "a.ts", line: 3, directive: "eslint-disable" }];
  const answer = raisedAnswer(
    { added: [addedRow(["b.ts", "r", "line"], 1)] },
    { ok: false, ruleless },
  );
  expect(renderAnswer(answer, "oxlint-baseline.json").split("\n").slice(2)).toStrictEqual([
    "✗ a directive that names no rule",
    "  a.ts:3  eslint-disable",
    "→ name the rules of each directive above, or remove it, then run `holdline oxlint raise` again",
  ]);
  const refused = raisedAnswer(
    {},
    { ok: false, refused: { reason: "baseline-modified", message: "m" } },
  );
  expect(renderAnswer(refused, "oxlint-baseline.json")).toBe("");
});
