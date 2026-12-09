// `holdline oxlint check` run as a project runs it: in a fixture repository, Oxlint's report on
// stdin, its exit code, stdout, stderr and the baseline's bytes the real ones.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { fixtureRepository, git } from "../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import { answerOf, diagnostic, reportOf } from "./testing/oxlintReports.js";
import { runHoldline } from "./testing/runHoldline.js";
import type { Ran } from "./testing/runHoldline.js";

const BASELINE = "oxlint-baseline.json";

type Entry = Parameters<typeof holdline.write<"oxlint-baseline">>[1]["entries"][number];

/** An entry of `src/a.ts`, of count 1 and reason `debt` unless `accepted` says otherwise. */
const entry = (rule: string, kind: Entry["kind"], accepted: Partial<Entry> = {}): Entry => ({
  file: "src/a.ts",
  rule,
  kind,
  count: 1,
  reason: "debt",
  ...accepted,
});

const baselineOf = (...entries: readonly Entry[]): string =>
  holdline.write("oxlint-baseline", { entries });

const SOURCE = "// oxlint-disable-next-line no-console -- logged on purpose\nconsole.log(1);\n";
const HELD = baselineOf(entry("no-console", "line"));
const CLEAN = reportOf(1);

let repository: FixtureRepository;

beforeEach(() => {
  repository = fixtureRepository();
});

afterEach(() => {
  repository.remove();
});

/** Writes the project: `src/a.ts` and the baseline. */
function project(source = SOURCE, baseline = HELD): void {
  repository.write({ "src/a.ts": source, [BASELINE]: baseline });
}

/** Commits the project, then runs `check --base HEAD`, and asserts the baseline's bytes are as they
 *  were. */
function check(input: string, args: readonly string[] = [], terminal = false): Ran {
  const before = repository.read(BASELINE);
  repository.commit();
  const ran = runHoldline(["oxlint", "check", ...args, "--base", "HEAD"], {
    cwd: repository.dir,
    input,
    terminal,
  });
  expect(repository.read(BASELINE)).toBe(before);
  return ran;
}

/** The last line of a failing `check` that grew nothing since HEAD, the base it names. */
const sinceHead = (): string =>
  `✓ nothing grown since HEAD (${git(repository.dir, ["rev-parse", "--short=7", "HEAD"]).trim()})`;

describe("holdline oxlint check judges the project", () => {
  test("passes a baseline that matches, with 0", () => {
    project();
    const ran = check(CLEAN);
    const head = git(repository.dir, ["rev-parse", "--short=7", "HEAD"]).trim();
    expect(ran).toStrictEqual({
      code: 0,
      stdout: `✓ oxlint: nothing past the baseline (1 entry, 1 debt), nothing grown since HEAD (${head})\n`,
      stderr: "",
    });
  });

  test("passes what init has just written", () => {
    repository.write({ "src/a.ts": SOURCE });
    const input = reportOf(1, [diagnostic("src/a.ts", "eslint(no-debugger)", "error")]);
    expect(runHoldline(["oxlint", "init"], { cwd: repository.dir, input }).code).toBe(0);
    expect(check(input).code).toBe(0);
  });

  test("names a new directive past the baseline, with 1", () => {
    project(SOURCE, baselineOf());
    const ran = check(CLEAN, ["--json"]);
    expect(ran.code).toBe(1);
    expect(answerOf(ran.stdout).past).toStrictEqual([
      { file: "src/a.ts", rule: "no-console", kind: "line", baseline: 0, found: 1 },
    ]);
    expect(check(CLEAN).stdout).toBe(
      `✗ past the baseline\n  src/a.ts  no-console  line  0 → 1\n${sinceHead()}\n`,
    );
  });

  test("names a stale entry, its counts and holdline oxlint prune", () => {
    project(SOURCE, baselineOf(entry("no-console", "line", { count: 2 })));
    expect(check(CLEAN)).toMatchObject({
      code: 1,
      stdout: `✗ above what the code has — run \`holdline oxlint prune\`\n  src/a.ts  no-console  line  2 → 1\n${sinceHead()}\n`,
    });
  });

  test("fails a directive that names no rule, naming line 14", () => {
    project(`${"\n".repeat(13)}// oxlint-disable-next-line\nconsole.log(1);\n`, baselineOf());
    expect(check(CLEAN)).toMatchObject({
      code: 1,
      stdout: `✗ a directive that names no rule\n  src/a.ts:14  oxlint-disable-next-line\n${sinceHead()}\n`,
    });
  });

  test("lists every failure in one answer", () => {
    project(
      `${SOURCE}// eslint-disable-next-line\nalert(1);\n`,
      baselineOf(entry("no-alert", "diagnostic", { reason: " " })),
    );
    const ran = check(CLEAN, ["--json"]);
    expect(ran.code).toBe(1);
    const { past, stale, unreasoned, ruleless } = answerOf(ran.stdout);
    expect([past, stale, unreasoned, ruleless].map((list) => list.length)).toStrictEqual([
      1, 1, 1, 1,
    ]);
    expect(check(CLEAN).stdout).toContain(
      "✗ without a reason\n  src/a.ts  no-alert    diagnostic\n",
    );
  });
});

/** A report Oxlint wrote, recorded with the contracts' tests, without its indentation. */
const RECORDED = JSON.stringify(
  JSON.parse(
    readFileSync(
      fileURLToPath(new URL("../contracts/testing/oxlintReports/1.96.0.json", import.meta.url)),
      "utf8",
    ),
  ),
);

describe("holdline oxlint check refuses with 2, the baseline unchanged", () => {
  test.each([
    { input: "", terminal: false, names: "no Oxlint report on stdin" },
    { input: "{oops", terminal: false, names: "not JSON" },
    { input: '{"files":[]}', terminal: false, names: "not Oxlint's report" },
    { input: "", terminal: true, names: "stdin is a terminal" },
    {
      input: reportOf(3),
      terminal: false,
      names: "Oxlint linted 3 files; holdline reads the directives of 1",
    },
  ])("naming $names", ({ input, terminal, names }) => {
    project();
    const ran = check(input, [], terminal);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain(names);
  });

  test.each([
    {
      moved: "`number_of_files`",
      input: RECORDED.replace('"number_of_files"', '"files_count"'),
    },
    {
      moved: "`diagnostics[0].filename`",
      input: RECORDED.replace(/"filename":"[^"]*"/u, '"filename":7'),
    },
  ])("a recorded report whose $moved moved, naming the versions", ({ moved, input }) => {
    project();
    const ran = check(input);
    expect(ran.code).toBe(2);
    expect(ran.stderr).toContain(moved);
    expect(ran.stderr).toContain(holdline.parse["oxlint-report"].accepts);
  });

  test("without a baseline, naming init, and creating none", () => {
    repository.write({ "src/a.ts": SOURCE });
    repository.commit();
    const ran = runHoldline(["oxlint", "check", "--base", "HEAD"], {
      cwd: repository.dir,
      input: CLEAN,
    });
    expect(ran.code).toBe(2);
    expect(ran.stderr).toContain("`holdline oxlint init`");
    expect(existsSync(path.join(repository.dir, BASELINE))).toBe(false);
  });

  const twice = entry("no-console", "line");

  test.each([
    {
      baseline: HELD.replace("holdline@0.1.0", "holdline@0.5.0"),
      names: ["newer-release", "pgrade holdline"],
    },
    {
      baseline: baselineOf(twice, entry("no-var", "line", { count: 3 })).replace(
        '"count": 3',
        '"count": "3"',
      ),
      names: ["invalid", "entries[1].count"],
    },
    { baseline: baselineOf(twice, twice), names: ["src/a.ts no-console line"] },
  ])("a baseline it cannot read, naming $names", ({ baseline, names }) => {
    project(SOURCE, baseline);
    const ran = check(CLEAN);
    expect(ran.code).toBe(2);
    for (const name of names) {
      expect(ran.stderr).toContain(name);
    }
  });

  /** The exit code and --json answer of `check` on a baseline whose $schema is `schema`. */
  const refusalWith = (schema: string): unknown => {
    project(SOURCE, HELD.replace(/"\$schema": "[^"]*"/u, `"$schema": "${schema}"`));
    const ran = check(CLEAN, ["--json"]);
    const answer: unknown = JSON.parse(ran.stdout);
    return { code: ran.code, answer };
  };

  test("a baseline stamped with the unscoped name, exactly as one with a foreign $schema", () => {
    const unscoped = refusalWith(
      "https://unpkg.com/holdline@0.1.0/json/oxlint-baseline.schema.json",
    );
    const foreign = refusalWith("https://example.com/oxlint-baseline.schema.json");
    const refused = { code: 2, answer: { refused: { reason: "baseline-unreadable" } } };
    expect(unscoped).toMatchObject(refused);
    expect(foreign).toMatchObject(refused);
  });
});

describe("holdline oxlint check --json", () => {
  test.each([
    { outcome: "a pass", input: CLEAN, baseline: HELD, code: 0 },
    { outcome: "a failure", input: CLEAN, baseline: baselineOf(), code: 1 },
    { outcome: "a refusal", input: "{oops", baseline: HELD, code: 2 },
  ])("answers $outcome with one check-answer and the same exit", ({ input, baseline, code }) => {
    project(SOURCE, baseline);
    const ran = check(input, ["--json"]);
    expect([ran.code, check(input).code]).toStrictEqual([code, code]);
    expect(holdline.parseDocument(ran.stdout)).toMatchObject({
      ok: true,
      format: "check-answer",
      stamp: "0.1.0",
      value: { command: "check", ok: code === 0 },
    });
  });

  test("names the base it compared with: the ref and the full commit HEAD resolves to", () => {
    project();
    const ran = check(CLEAN, ["--json"]);
    const head = git(repository.dir, ["rev-parse", "HEAD"]).trim();
    expect(answerOf(ran.stdout).base).toStrictEqual({ ref: "HEAD", commit: head });
  });
});

describe("holdline --help", () => {
  test("lists check in the oxlint group", () => {
    const ran = runHoldline(["oxlint", "--help"], { cwd: repository.dir, input: "" });
    // The help wraps long summaries: compare with the spaces collapsed.
    expect(`${ran.stdout}${ran.stderr}`.replaceAll(/\s+/gu, " ")).toContain(
      "check [options] Compare Oxlint's report on stdin with oxlint-baseline.json; write nothing",
    );
  });
});
