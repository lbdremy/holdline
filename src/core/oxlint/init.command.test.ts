// The `init` use case, on plain inputs: the order of its refusals, each asking nothing after it,
// and the answer and the baseline's text when it writes one.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import { init } from "./index.js";
import type { Stdin } from "../baseline/index.js";
import type { Decision, FileComments, Listing } from "./index.js";

type InitInputs = Parameters<typeof init>[0];

/** What the inputs were asked, in order. */
type Asked = "stdin" | "listed" | "baselineExists" | "comments";

/** A project as the inputs answer it. */
interface Project {
  readonly stdin: Stdin;
  readonly listing?: Listing;
  readonly exists?: boolean;
  readonly comments?: readonly FileComments[];
}

/** The inputs of a project, each telling `asking` that it was asked. */
function inputsOf(project: Project, asking: (name: Asked) => void): InitInputs {
  const answer = <T>(name: Asked, value: T): Effect.Effect<T> =>
    Effect.sync(() => {
      asking(name);
      return value;
    });
  return {
    stdin: () => answer("stdin", project.stdin),
    listed: () => answer("listed", project.listing ?? { ok: true, files: ["src/a.ts"] }),
    baselineExists: () => answer("baselineExists", project.exists ?? false),
    comments: () => answer("comments", project.comments ?? []),
  };
}

const report = (files: number, diagnostics: readonly unknown[] = []): Stdin => ({
  kind: "text",
  text: JSON.stringify({ diagnostics, number_of_files: files }),
});

const COMMENTS: readonly FileComments[] = [
  {
    file: "src/a.ts",
    comments: [
      { value: " oxlint-disable-next-line no-console", line: 2 },
      { value: " eslint-disable-next-line", line: 9 },
    ],
  },
];

/** `init` run on `project`, and what it asked. */
function run(project: Project): Decision & { readonly asked: readonly Asked[] } {
  const asked: Asked[] = [];
  const decision = Effect.runSync(
    init(
      inputsOf(project, (name) => {
        asked.push(name);
      }),
    ),
  );
  return { ...decision, asked };
}

describe("init refuses, in order, asking nothing after a refusal", () => {
  test("a report it cannot read, before listing any file", () => {
    expect(run({ stdin: { kind: "terminal" } })).toMatchObject({
      answer: { command: "init", ok: false, refused: { reason: "stdin-terminal" } },
      write: null,
      asked: ["stdin"],
    });
  });

  test("files git cannot list, before the baseline", () => {
    const listing: Listing = { ok: false, message: "fatal: not a git repository" };
    const ran = run({ stdin: report(1), listing });
    expect(ran).toMatchObject({
      answer: { refused: { reason: "no-file-list" } },
      write: null,
      asked: ["stdin", "listed"],
    });
    expect(ran).toHaveProperty(
      "answer.refused.message",
      expect.stringContaining("fatal: not a git repository"),
    );
  });

  test.each([
    { files: 1, refused: true },
    { files: 2, refused: false },
    { files: 3, refused: true },
  ])("a report of $files files against 2 listed refused: $refused", ({ files, refused }) => {
    const listing: Listing = { ok: true, files: ["a.ts", "b.ts"] };
    const ran = run({ stdin: report(files), listing });
    expect(ran.answer.refused?.reason === "file-count").toBe(refused);
    expect(ran.write === null).toBe(refused);
  });

  test("a report of other files, naming both numbers, before the baseline", () => {
    const ran = run({ stdin: report(3), exists: true });
    expect(ran).toMatchObject({
      answer: { refused: { reason: "file-count" } },
      write: null,
      asked: ["stdin", "listed"],
    });
    expect(ran).toHaveProperty(
      "answer.refused.message",
      expect.stringContaining("Oxlint linted 3 files; holdline reads the directives of 1."),
    );
  });

  test("an existing baseline, naming prune, before reading any comment", () => {
    expect(run({ stdin: report(1), exists: true })).toStrictEqual({
      answer: {
        tool: "oxlint",
        command: "init",
        ok: false,
        refused: {
          reason: "baseline-exists",
          message:
            "oxlint-baseline.json exists; `init` writes it once. Run `holdline oxlint prune` to lower it.",
        },
        past: [],
        stale: [],
        unreasoned: [],
        ruleless: [],
      },
      write: null,
      asked: ["stdin", "listed", "baselineExists"],
    });
  });
});

describe("init writes the first baseline", () => {
  test("with one entry per file, rule and kind, and says how many", () => {
    const diagnostics = [
      { filename: "src/a.ts", code: "eslint(no-console)", message: "m", severity: "error" },
    ];
    const ran = run({
      stdin: report(1, diagnostics),
      comments: [{ file: "src/a.ts", comments: [{ value: " oxlint-disable no-alert", line: 1 }] }],
    });
    const entries = [
      { file: "src/a.ts", rule: "no-alert", kind: "file" as const, count: 1, reason: "debt" },
      {
        file: "src/a.ts",
        rule: "no-console",
        kind: "diagnostic" as const,
        count: 1,
        reason: "debt",
      },
    ];
    expect(ran).toStrictEqual({
      answer: {
        tool: "oxlint",
        command: "init",
        ok: true,
        past: [],
        stale: [],
        unreasoned: [],
        ruleless: [],
        written: { file: "oxlint-baseline.json", entries: 2, debt: 2 },
      },
      write: holdline.write("oxlint-baseline", { entries }),
      asked: ["stdin", "listed", "baselineExists", "comments"],
    });
  });

  test("without a directive that names no rule, and fails naming its file and line", () => {
    const ran = run({ stdin: report(1), comments: COMMENTS });
    expect(ran.answer).toMatchObject({
      ok: false,
      ruleless: [{ file: "src/a.ts", line: 9, directive: "eslint-disable-next-line" }],
      written: { entries: 1 },
    });
    expect(ran.answer).not.toHaveProperty("refused");
    expect(holdline.parseDocument(String(ran.write))).toMatchObject({
      ok: true,
      value: {
        entries: [{ file: "src/a.ts", rule: "no-console", kind: "line", count: 1, reason: "debt" }],
      },
    });
  });
});
