// The `raise` use case, on plain inputs: the order of its refusals, each asking nothing after it
// and writing nothing, and what it writes, or leaves, otherwise.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import type { BaselineAtBase } from "../baseline/index.js";
import { raise } from "./index.js";
import type { Decision } from "./index.js";

type Asked = "stdin" | "baselineAtHead" | "baselineText";

type Entry = Parameters<typeof holdline.write<"knip-baseline">>[1]["entries"][number];

const report = (
  names: readonly string[],
  hints: readonly (readonly [string, string])[] = [],
): string =>
  holdline.write("knip-report", {
    reported: ["exports"],
    findings: names.map((name) => ({ file: "a.ts", type: "exports", name })),
    hints: hints.map(([type, identifier]) => ({ type, identifier })),
    hintsGiven: true,
    configLoadErrors: false,
  });

const entry = (name: string, reason = "debt", type = "exports"): Entry => ({
  file: "a.ts",
  type,
  name,
  reason,
});

const baselineOf = (...entries: readonly Entry[]): string =>
  holdline.write("knip-baseline", { entries });

const COMMIT = "0123456789abcdef0123456789abcdef01234567";

const committed = (text: string): BaselineAtBase => ({ kind: "text", commit: COMMIT, text });

const HEAD = baselineOf(entry("gone", "why gone"), entry("kept", "why"));

const PAST = report(["kept", "fresh"]);

const RAISED = baselineOf(entry("fresh"), entry("gone", "why gone"), entry("kept", "why"));

/** A project as the inputs answer it; the working copy is HEAD's unless given. */
interface Project {
  readonly stdin?: string;
  readonly head?: BaselineAtBase;
  readonly working?: string | null;
  readonly reason?: string;
}

function run(project: Project): Decision & { readonly asked: readonly Asked[] } {
  const asked: Asked[] = [];
  const answer = <T>(name: Asked, value: T): Effect.Effect<T> =>
    Effect.sync(() => {
      asked.push(name);
      return value;
    });
  const decision = Effect.runSync(
    raise({
      reason: project.reason ?? null,
      reports: [],
      stdin: () => answer("stdin", { kind: "text", text: project.stdin ?? PAST } as const),
      reportFile: () => Effect.die(new Error("no file is named")),
      baselineAtHead: () => answer("baselineAtHead", project.head ?? committed(HEAD)),
      baselineText: () =>
        answer("baselineText", project.working === undefined ? HEAD : project.working),
    }),
  );
  return { ...decision, asked };
}

describe("raise refuses, in prune's order, writing nothing and asking nothing after a refusal", () => {
  test("a report it cannot read, before HEAD", () => {
    expect(run({ stdin: "{oops" })).toMatchObject({
      answer: { command: "raise", ok: false, refused: { reason: "not-json" } },
      write: null,
      asked: ["stdin"],
    });
  });

  test("a hint, listing it, before HEAD", () => {
    expect(run({ stdin: report([], [["entry-empty", "src/nope.ts"]]) })).toMatchObject({
      answer: {
        refused: { reason: "config-hints" },
        hints: [{ type: "entry-empty", identifier: "src/nope.ts" }],
      },
      write: null,
      asked: ["stdin"],
    });
  });

  test.each([
    { at: "no commit", head: { kind: "unresolved" as const }, reason: "no-baseline" },
    {
      at: "no file",
      head: { kind: "missing" as const, commit: COMMIT },
      reason: "no-baseline",
    },
    { at: "not JSON", head: committed("{oops"), reason: "baseline-unreadable" },
    {
      at: "an entry twice",
      head: committed(baselineOf(entry("x"), entry("x"))),
      reason: "duplicate-entries",
    },
  ])("HEAD with $at: $reason, before the working copy", ({ head, reason }) => {
    expect(run({ head, working: "{oops" })).toMatchObject({
      answer: { refused: { reason } },
      write: null,
      asked: ["stdin", "baselineAtHead"],
    });
  });

  test("an entry of HEAD's whose type no report reports, before the working copy", () => {
    const head = committed(baselineOf(entry("vitest", "debt", "devDependencies")));
    expect(run({ head, working: "{oops" })).toMatchObject({
      answer: { refused: { reason: "uncovered-type" } },
      write: null,
      asked: ["stdin", "baselineAtHead"],
    });
  });

  test.each([
    { copy: "absent", working: null },
    { copy: "unparsable", working: "{oops" },
    { copy: "edited", working: baselineOf(entry("gone", "why gone"), entry("kept", "edited")) },
  ])("a working copy that is $copy", ({ working }) => {
    expect(run({ working })).toMatchObject({
      answer: { refused: { reason: "baseline-modified" } },
      write: null,
    });
  });
});

describe("raise answers", () => {
  test("the finding added, every entry kept, the gone one named", () => {
    const decision = run({});
    expect(decision.answer).toStrictEqual({
      tool: "knip",
      command: "raise",
      ok: true,
      past: [],
      stale: [],
      unreasoned: [],
      hints: [],
      baseline: { entries: 3, debt: 1 },
      raised: {
        from: { ref: "HEAD", commit: COMMIT },
        reason: "debt",
        added: [entry("fresh")],
        gone: [entry("gone", "why gone")],
      },
    });
    expect(decision.write).toBe(RAISED);
  });

  test("the added entry takes the reason given", () => {
    expect(run({ reason: "turned on" }).answer.raised?.added).toStrictEqual([
      entry("fresh", "turned on"),
    ]);
  });

  test("a working copy that holds the raise is not written", () => {
    expect(run({ working: RAISED })).toMatchObject({ answer: { ok: true }, write: null });
  });
});
