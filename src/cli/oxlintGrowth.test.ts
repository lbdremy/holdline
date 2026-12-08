// `holdline oxlint check --base` on a baseline that grew since the base, run as a project runs it:
// in a fixture repository whose `origin/main` is a commit the tests make, Oxlint's report on stdin
// matching the working baseline, so that growth is the only thing that can fail.
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import {
  commitAll,
  fixtureRepository,
  git,
  hashOf,
  pointOriginMainAt,
} from "../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import { answerOf, diagnostic, reportOf } from "./testing/oxlintReports.js";
import { runHoldline } from "./testing/runHoldline.js";
import type { Ran } from "./testing/runHoldline.js";

const BASELINE = "oxlint-baseline.json";
const ORIGIN = ["--base", "origin/main"];
const HEADING = "— only the maintainer raises the baseline";

type Entry = Parameters<typeof holdline.write<"oxlint-baseline">>[1]["entries"][number];

/** An entry for `rule` in `file`, of kind `diagnostic`, of count 1 and reason `debt` unless told. */
const entry = (file: string, rule: string, accepted: Partial<Entry> = {}): Entry => ({
  file,
  rule,
  kind: "diagnostic",
  count: 1,
  reason: "debt",
  ...accepted,
});

const baselineOf = (...entries: readonly Entry[]): string =>
  holdline.write("oxlint-baseline", { entries });

/** What the code has: `count` diagnostics of `rule` in `file`. */
const found = (file: string, rule: string, count = 1): Found => ({ file, rule, count });
interface Found {
  readonly file: string;
  readonly rule: string;
  readonly count: number;
}

/** The code Oxlint writes for a rule, as `ruleOf` reads it back. */
const codeOf = (rule: string): string =>
  rule.includes("/") ? `${rule.replace("/", "(")})` : `eslint(${rule})`;

let repository: FixtureRepository;

beforeEach(() => {
  repository = fixtureRepository();
});

afterEach(() => {
  repository.remove();
});

/** What a project is: the baseline committed at `origin/main`, the working copy's baseline, what the
 *  code has, and the source of the files that hold more than `export {};`. */
interface Project {
  readonly base: readonly Entry[];
  readonly working: readonly Entry[];
  readonly found: readonly Found[];
  readonly sources?: Readonly<Record<string, string>>;
}

/** Commits the project with its base baseline, points `origin/main` there, writes the working
 *  baseline over it, and gives Oxlint's report of the code. */
function setup({ base, working, found: has, sources = {} }: Project): string {
  const files = new Set([
    ...has.map(({ file }) => file),
    ...base.map(({ file }) => file),
    ...working.map(({ file }) => file),
    ...Object.keys(sources),
  ]);
  repository.write(Object.fromEntries([...files].map((file) => [file, "export {};\n"])));
  repository.write({ ...sources, [BASELINE]: baselineOf(...base) });
  repository.commit();
  pointOriginMainAt(repository.dir);
  repository.write({ [BASELINE]: baselineOf(...working) });
  const diagnostics = has.flatMap(({ file, rule, count }) =>
    Array.from({ length: count }, () => diagnostic(file, codeOf(rule), "error")),
  );
  return reportOf(files.size, diagnostics);
}

const check = (input: string, args: readonly string[] = ORIGIN): Ran =>
  runHoldline(["oxlint", "check", ...args], { cwd: repository.dir, input });

/** The first 7 characters of the commit `ref` names. */
const shortOf = (ref: string): string => hashOf(repository.dir, ref).slice(0, 7);

describe("holdline oxlint check fails on growth since the base", () => {
  test("lists a raised count, relabelled debt and a new entry, nothing past, stale or unreasoned", () => {
    const parse = "src/core/parse.ts";
    const old = "src/legacy/old.ts";
    const run = "src/cli/run.ts";
    const input = setup({
      base: [
        entry(parse, "typescript/no-explicit-any", { count: 2 }),
        entry(old, "unicorn/no-process-exit"),
      ],
      working: [
        entry(parse, "typescript/no-explicit-any", { count: 3 }),
        entry(old, "unicorn/no-process-exit", { reason: "kept on purpose" }),
        entry(run, "no-console"),
      ],
      found: [
        found(parse, "typescript/no-explicit-any", 3),
        found(old, "unicorn/no-process-exit"),
        found(run, "no-console"),
      ],
    });
    expect(check(input)).toStrictEqual({
      code: 1,
      stdout: [
        `✗ grown since origin/main (${shortOf("origin/main")}) ${HEADING}`,
        "  src/cli/run.ts     no-console                  diagnostic  0 → 1, new",
        "  src/core/parse.ts  typescript/no-explicit-any  diagnostic  2 → 3",
        "  src/legacy/old.ts  unicorn/no-process-exit     diagnostic  debt → exception",
        "",
      ].join("\n"),
      stderr: "",
    });
    const answer = answerOf(check(input, [...ORIGIN, "--json"]).stdout);
    expect([answer.past, answer.stale, answer.unreasoned, answer.ruleless]).toStrictEqual([
      [],
      [],
      [],
      [],
    ]);
  });

  test("passes when the working copy only lowers the base's baseline, and says nothing grew", () => {
    const input = setup({
      base: [
        entry("a.ts", "no-alert", { count: 3, reason: "x" }),
        entry("b.ts", "no-eval"),
        entry("c.ts", "no-var", { reason: "kept" }),
        entry("d.ts", "no-with", { reason: "kept" }),
      ],
      working: [
        entry("a.ts", "no-alert", { count: 2, reason: "x" }),
        entry("c.ts", "no-var"),
        entry("d.ts", "no-with", { reason: "still kept" }),
      ],
      found: [found("a.ts", "no-alert", 2), found("c.ts", "no-var"), found("d.ts", "no-with")],
    });
    expect(check(input)).toStrictEqual({
      code: 0,
      stdout: `✓ oxlint: nothing past the baseline (3 entries, 1 debt), nothing grown since origin/main (${shortOf("origin/main")})\n`,
      stderr: "",
    });
  });
});

describe("on the base branch", () => {
  test("only an entry not committed yet fails, and it passes once committed and origin/main moves", () => {
    const held = entry("a.ts", "no-alert");
    const added = entry("b.ts", "no-eval");
    const input = setup({ base: [held], working: [held], found: [found("a.ts", "no-alert")] });
    const first = answerOf(check(input, [...ORIGIN, "--json"]).stdout);
    expect([check(input).code, first.base]).toStrictEqual([
      0,
      { ref: "origin/main", commit: hashOf(repository.dir) },
    ]);

    repository.write({ "b.ts": "export {};\n", [BASELINE]: baselineOf(held, added) });
    const both = reportOf(2, [
      diagnostic("a.ts", codeOf("no-alert"), "error"),
      diagnostic("b.ts", codeOf("no-eval"), "error"),
    ]);
    const second = check(both);
    expect(second.code).toBe(1);
    expect(second.stdout).toContain("  b.ts  no-eval  diagnostic  0 → 1, new\n");

    repository.commit();
    pointOriginMainAt(repository.dir);
    const third = check(both, [...ORIGIN, "--json"]);
    expect(third.code).toBe(0);
    expect(answerOf(third.stdout).base?.commit).toBe(hashOf(repository.dir));
  });

  test("the ref is read as it is: main's tip fails what the merge base passes", () => {
    const held = entry("a.ts", "no-alert");
    const extra = entry("b.ts", "no-eval");
    const input = setup({
      base: [held, extra],
      working: [held, extra],
      found: [found("a.ts", "no-alert"), found("b.ts", "no-eval")],
    });
    git(repository.dir, ["checkout", "--quiet", "-b", "feature"]);
    git(repository.dir, ["checkout", "--quiet", "main"]);
    repository.write({ [BASELINE]: baselineOf(held) });
    commitAll(repository.dir, "main prunes the baseline");
    git(repository.dir, ["checkout", "--quiet", "feature"]);
    const forkPoint = git(repository.dir, ["merge-base", "main", "HEAD"]).trim();

    const atTip = check(input, ["--base", "main", "--json"]);
    expect([atTip.code, answerOf(atTip.stdout).base?.commit]).toStrictEqual([
      1,
      hashOf(repository.dir, "main"),
    ]);
    expect(answerOf(atTip.stdout).grown).toMatchObject([{ rule: "no-eval", growth: "new-entry" }]);

    const atForkPoint = check(input, ["--base", forkPoint, "--json"]);
    expect([atForkPoint.code, answerOf(atForkPoint.stdout).base?.commit]).toStrictEqual([
      0,
      forkPoint,
    ]);
  });
});

describe("holdline oxlint check --json", () => {
  const held = entry("a.ts", "no-alert");
  const grew = {
    file: "b.ts",
    rule: "no-eval",
    kind: "diagnostic",
    growth: "new-entry",
    base: 0,
    count: 1,
  };
  const projects = [
    { outcome: "growth", code: 1, ok: false, has: [found("b.ts", "no-eval")], grown: [grew] },
    { outcome: "a pass", code: 0, ok: true, has: [], grown: [] },
  ];

  test.each(projects)(
    "answers $outcome with the base, grown and the same exit",
    ({ code, ok, has, grown }) => {
      const input = setup({
        base: [held],
        working: [held, ...has.map(({ file, rule }) => entry(file, rule))],
        found: [found("a.ts", "no-alert"), ...has],
      });
      const json = check(input, [...ORIGIN, "--json"]);
      expect([json.code, check(input).code]).toStrictEqual([code, code]);
      expect(holdline.parseDocument(json.stdout)).toMatchObject({
        ok: true,
        format: "check-answer",
        stamp: "0.1.0",
      });
      expect(answerOf(json.stdout)).toMatchObject({
        ok,
        base: { ref: "origin/main", commit: hashOf(repository.dir, "origin/main") },
        grown,
      });
    },
  );

  test("one answer lists a past count, a stale entry, an unreasoned one, a ruleless directive and growth", () => {
    const input = setup({
      base: [
        entry("b.ts", "no-console"),
        entry("b.ts", "no-eval", { count: 2 }),
        entry("b.ts", "no-var", { reason: " " }),
      ],
      working: [
        entry("b.ts", "no-console"),
        entry("b.ts", "no-eval", { count: 2 }),
        entry("b.ts", "no-var", { reason: " " }),
        entry("b.ts", "no-alert"),
      ],
      found: [
        found("b.ts", "no-console", 2),
        found("b.ts", "no-eval"),
        found("b.ts", "no-var"),
        found("b.ts", "no-alert"),
      ],
      sources: { "a.ts": "// eslint-disable-next-line\nalert(1);\n" },
    });
    const ran = check(input, [...ORIGIN, "--json"]);
    expect(ran.code).toBe(1);
    const answer = answerOf(ran.stdout);
    expect([
      answer.past.map(({ rule }) => rule),
      answer.stale.map(({ rule }) => rule),
      answer.unreasoned.map(({ rule }) => rule),
      answer.ruleless.map(({ file, line }) => `${file}:${String(line)}`),
      answer.grown?.map(({ rule, growth }) => `${rule} ${growth}`),
    ]).toStrictEqual([["no-console"], ["no-eval"], ["no-var"], ["a.ts:1"], ["no-alert new-entry"]]);
    for (const heading of [
      "✗ past the baseline",
      "✗ above what the code has",
      "✗ without a reason",
      "✗ a directive that names no rule",
      "✗ grown since origin/main",
    ]) {
      expect(check(input).stdout).toContain(heading);
    }
  });
});
