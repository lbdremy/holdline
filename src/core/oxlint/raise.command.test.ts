// The `raise` use case, on plain inputs: the order of its refusals, each asking nothing after it
// and writing nothing, and what it writes, or leaves, otherwise.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import { raise } from "./index.js";
import type { BaselineAtBase, Stdin } from "../baseline/index.js";
import type { Comment, Decision } from "./index.js";

type Entry = Parameters<typeof holdline.write<"oxlint-baseline">>[1]["entries"][number];

/** What the inputs were asked, in order. */
type Asked = "stdin" | "listed" | "baselineAtHead" | "comments" | "baselineText";

/** A project as the inputs answer it. */
interface Project {
  readonly stdin?: Stdin;
  readonly head: BaselineAtBase;
  /** The working copy's text: `HEAD` unless given. */
  readonly working?: string | null;
  readonly reason?: string | null;
  readonly comments?: readonly Comment[];
}

const diagnostic = (code: string): unknown => ({ filename: "src/a.ts", code, message: "m" });

const report = (diagnostics: readonly unknown[] = [], files = 1): Stdin => ({
  kind: "text",
  text: JSON.stringify({ diagnostics, number_of_files: files }),
});

const entry = (rule: string, count: number, reason = "debt"): Entry => ({
  file: "src/a.ts",
  rule,
  kind: "diagnostic",
  count,
  reason,
});

const baselineOf = (...entries: readonly Entry[]): string =>
  holdline.write("oxlint-baseline", { entries });

const COMMIT = "0123456789abcdef0123456789abcdef01234567";

const committed = (text: string): BaselineAtBase => ({ kind: "text", commit: COMMIT, text });

const HEAD = baselineOf(entry("no-alert", 1), entry("no-console", 1, "why"));

/** One `no-console` past HEAD's entry, one `no-var` without an entry, no `no-alert`. */
const PAST = report(
  ["no-console", "no-console", "no-var"].map((rule) => diagnostic(`eslint(${rule})`)),
);

const RAISED = baselineOf(entry("no-alert", 1), entry("no-console", 2, "why"), entry("no-var", 1));

/** `raise` run on `project`, and what it asked. */
function run(project: Project): Decision & { readonly asked: readonly Asked[] } {
  const asked: Asked[] = [];
  const answer = <T>(name: Asked, value: T): Effect.Effect<T> =>
    Effect.sync(() => {
      asked.push(name);
      return value;
    });
  const head = project.head;
  const decision = Effect.runSync(
    raise({
      reason: project.reason ?? null,
      stdin: () => answer("stdin", project.stdin ?? PAST),
      listed: () => answer("listed", { ok: true as const, files: ["src/a.ts"] }),
      baselineAtHead: () => answer("baselineAtHead", head),
      comments: () => answer("comments", [{ file: "src/a.ts", comments: project.comments ?? [] }]),
      baselineText: () =>
        answer("baselineText", project.working === undefined ? HEAD : project.working),
    }),
  );
  return { ...decision, asked };
}

describe("raise refuses, in prune's order, writing nothing and asking nothing after a refusal", () => {
  test("a bad report wins over a missing HEAD baseline", () => {
    expect(run({ stdin: report([], 2), head: { kind: "missing", commit: COMMIT } })).toMatchObject({
      answer: { command: "raise", ok: false, refused: { reason: "file-count" } },
      write: null,
      asked: ["stdin", "listed"],
    });
  });

  test.each([
    { head: { kind: "missing" as const, commit: COMMIT }, reason: "no-baseline" },
    { head: { kind: "unresolved" as const }, reason: "no-baseline" },
    { head: committed("{oops"), reason: "baseline-unreadable" },
    {
      head: committed(baselineOf(entry("no-console", 1), entry("no-console", 2))),
      reason: "duplicate-entries",
    },
  ])("$reason at HEAD wins over a modified working copy", ({ head, reason }) => {
    const ran = run({ head, working: "{oops" });
    expect(ran).toMatchObject({
      answer: { command: "raise", ok: false, refused: { reason } },
      write: null,
      asked: ["stdin", "listed", "baselineAtHead"],
    });
  });

  test("names init when HEAD holds no baseline", () => {
    expect(run({ head: { kind: "missing", commit: COMMIT } }).answer.refused).toStrictEqual({
      reason: "no-baseline",
      message:
        "HEAD holds no oxlint-baseline.json: write the first one with `holdline oxlint init`.",
    });
  });

  test.each([
    { copy: "absent", working: null },
    { copy: "unreadable", working: "{oops" },
    {
      copy: "with two entries for one key",
      working: baselineOf(entry("no-alert", 1), entry("no-alert", 1)),
    },
    {
      copy: "with a reason edited",
      working: baselineOf(entry("no-alert", 1), entry("no-console", 1)),
    },
  ])("a working copy $copy: baseline-modified", ({ working }) => {
    expect(run({ head: committed(HEAD), working })).toMatchObject({
      answer: {
        command: "raise",
        ok: false,
        refused: {
          reason: "baseline-modified",
          message:
            "oxlint-baseline.json differs from HEAD's: commit it, or restore it (`git restore oxlint-baseline.json`), then raise.",
        },
      },
      write: null,
      asked: ["stdin", "listed", "baselineAtHead", "comments", "baselineText"],
    });
  });
});

describe("raise accepts what is past HEAD's baseline", () => {
  const key = { file: "src/a.ts", kind: "diagnostic" };

  test("writes the raise over HEAD's entries, and answers what it added, raised and found gone", () => {
    const ran = run({ head: committed(HEAD) });
    expect(ran.write).toBe(RAISED);
    expect(ran.answer).toStrictEqual({
      tool: "oxlint",
      command: "raise",
      ok: true,
      past: [],
      stale: [],
      unreasoned: [],
      ruleless: [],
      baseline: { entries: 3, debt: 2 },
      raised: {
        from: { ref: "HEAD", commit: COMMIT },
        reason: "debt",
        added: [{ ...key, rule: "no-var", baseline: 0, found: 1 }],
        ownReasons: 0,
        raised: [{ ...key, rule: "no-console", baseline: 1, found: 2 }],
        gone: [{ ...key, rule: "no-alert", baseline: 1, found: 0 }],
      },
    });
  });

  test("leaves a working copy that already holds the raise, in any order", () => {
    const reordered = baselineOf(
      entry("no-var", 1),
      entry("no-console", 2, "why"),
      entry("no-alert", 1),
    );
    const ran = run({ head: committed(HEAD), working: RAISED });
    expect(ran.write).toBeNull();
    expect(ran.answer.ok).toBe(true);
    expect(run({ head: committed(HEAD), working: reordered }).write).toBeNull();
  });

  test("gives the added entries --reason, and names it in the answer", () => {
    const ran = run({ head: committed(HEAD), reason: "Turned on." });
    expect(ran.write).toBe(
      baselineOf(
        entry("no-alert", 1),
        entry("no-console", 2, "why"),
        entry("no-var", 1, "Turned on."),
      ),
    );
    expect(ran.answer.raised?.reason).toBe("Turned on.");
  });

  test("fails on a directive that names no rule, the raise still written", () => {
    const ran = run({ head: committed(HEAD), comments: [{ value: " eslint-disable", line: 1 }] });
    expect(ran.answer).toMatchObject({
      ok: false,
      ruleless: [{ file: "src/a.ts", line: 1, directive: "eslint-disable" }],
    });
    expect(ran.write).toBe(RAISED);
  });
});
