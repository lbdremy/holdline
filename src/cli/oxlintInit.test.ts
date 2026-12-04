// `holdline oxlint init` run as a project runs it: in a fixture repository, Oxlint's report on
// stdin, its exit code, stdout, stderr and the baseline it writes the real ones.
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { fixtureRepository } from "../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../adapters/testing/fixtureRepository.js";
import type { CheckAnswer } from "../contracts/checkAnswer.js";
import { holdline } from "../contracts/holdline.js";
import { runHoldline } from "./testing/runHoldline.js";

const BASELINE = "oxlint-baseline.json";

/** A diagnostic as Oxlint writes it, with the fields holdline ignores. */
const diagnostic = (filename: string, code: string, severity: string): unknown => ({
  message: "a finding",
  code,
  severity,
  filename,
  labels: [{ span: { offset: 0, length: 1, line: 1, column: 1 } }],
});

/** Oxlint's report of `files` files with `diagnostics`. */
const reportOf = (files: number, diagnostics: readonly unknown[] = []): string =>
  JSON.stringify({ diagnostics, number_of_files: files, number_of_rules: 96, threads_count: 4 });

/** Two files with directives of every form, and diagnostics of two severities. */
const PROJECT = {
  "src/a.ts": [
    "// oxlint-disable-next-line no-console -- logged on purpose",
    "console.log(1);",
    "/* oxlint-disable no-debugger, no-alert */",
    "debugger;",
    "",
  ].join("\n"),
  "src/b.ts": "export const x: any = 1; // eslint-disable-line typescript/no-explicit-any\n",
};

const PROJECT_REPORT = reportOf(2, [
  diagnostic("src/a.ts", "eslint(no-debugger)", "warning"),
  diagnostic("src/a.ts", "eslint(no-debugger)", "error"),
  diagnostic("src/b.ts", "typescript(no-explicit-any)", "error"),
]);

const KINDS = ["diagnostic", "line", "file"] as const;

/** The entry `init` writes at `place`, its file, rule and kind separated by spaces. */
function entry(
  place: string,
  count: number,
  reason = "debt",
): {
  readonly file: string;
  readonly rule: string;
  readonly kind: (typeof KINDS)[number];
  readonly count: number;
  readonly reason: string;
} {
  const [file = "", rule = "", named = ""] = place.split(" ");
  const kind = KINDS.find((each) => each === named) ?? "line";
  return { file, rule, kind, count, reason };
}

/** A JSON text's value. */
const jsonOf = (text: string): unknown => JSON.parse(text);

/** The body of the check-answer `text` holds; a text that is none fails the test. */
function answerOf(text: string): CheckAnswer {
  const read = holdline.parse["check-answer"](text);
  if (!read.ok) {
    throw new Error(`not a check-answer: ${read.failure.message}`);
  }
  return read.value;
}

let repository: FixtureRepository;

beforeEach(() => {
  repository = fixtureRepository();
});

afterEach(() => {
  repository.remove();
});

const init = (input: string, json: readonly string[] = []): ReturnType<typeof runHoldline> =>
  runHoldline(["oxlint", "init", ...json], { cwd: repository.dir, input });

describe("holdline oxlint init on a project without a baseline", () => {
  test("writes $schema, $comment, then one entry per file, rule and kind, ordered", () => {
    repository.write(PROJECT);
    repository.commit();
    const ran = init(PROJECT_REPORT);
    expect(ran).toStrictEqual({
      code: 0,
      stdout:
        "✓ wrote oxlint-baseline.json: 6 entries, 5 with the reason `debt`, 1 with their directives' own\n",
      stderr: "",
    });
    const text = repository.read(BASELINE);
    expect(text).toBe(
      holdline.write("oxlint-baseline", {
        entries: [
          entry("src/a.ts no-alert file", 1),
          entry("src/a.ts no-console line", 1, "logged on purpose"),
          entry("src/a.ts no-debugger diagnostic", 2),
          entry("src/a.ts no-debugger file", 1),
          entry("src/b.ts typescript/no-explicit-any diagnostic", 1),
          entry("src/b.ts typescript/no-explicit-any line", 1),
        ],
      }),
    );
    expect(text).toMatch(
      /^\{\n {2}"\$schema": "[^"]+",\n {2}"\$comment": "[^"]+",\n {2}"entries"/u,
    );
    expect(holdline.parseDocument(text)).toMatchObject({
      ok: true,
      format: "oxlint-baseline",
      stamp: "0.1.0",
    });
  });

  test("starts the file with the stamp URL of oxlint-baseline 0.1.0", () => {
    repository.write(PROJECT);
    expect(init(PROJECT_REPORT).code).toBe(0);
    expect(jsonOf(repository.read(BASELINE))).toHaveProperty(
      "$schema",
      "https://unpkg.com/holdline@0.1.0/json/oxlint-baseline.schema.json",
    );
  });

  test("reads the tracked and untracked files git does not ignore, outside the ignorePatterns", () => {
    const directive = "// oxlint-disable-next-line no-console\nconsole.log(1);\n";
    repository.write({
      ".gitignore": "ignored.ts\n",
      ".oxlintrc.json": '{\n  // generated code\n  "ignorePatterns": ["generated/",],\n}\n',
      "tracked.ts": directive,
      "generated/out.ts": directive,
      "notes.md": directive,
    });
    repository.commit();
    repository.write({ "untracked.ts": directive, "ignored.ts": directive });
    expect(init(reportOf(2)).code).toBe(0);
    expect(jsonOf(repository.read(BASELINE))).toHaveProperty("entries", [
      entry("tracked.ts no-console line", 1),
      entry("untracked.ts no-console line", 1),
    ]);
  });
});

describe("holdline oxlint init and a directive that names no rule", () => {
  test("exits 1 naming the file and the line, and writes the baseline without it", () => {
    repository.write({
      "src/adapters/git.ts": `${"\n".repeat(13)}// oxlint-disable-next-line\nconsole.log(1);\n`,
    });
    const ran = init(reportOf(1));
    expect(ran.code).toBe(1);
    expect(ran.stdout).toBe(
      [
        "✓ wrote oxlint-baseline.json: 0 entries, each with the reason `debt`",
        "✗ a directive that names no rule",
        "  src/adapters/git.ts:14  oxlint-disable-next-line",
        "",
      ].join("\n"),
    );
    expect(jsonOf(repository.read(BASELINE))).toHaveProperty("entries", []);
  });
});

describe("holdline oxlint init on a project with a baseline", () => {
  test("exits 2 naming holdline oxlint prune and leaves the baseline's bytes unchanged", () => {
    repository.write({ ...PROJECT, [BASELINE]: '{ "kept": "as it is" }\n' });
    const ran = init(PROJECT_REPORT);
    expect(ran.code).toBe(2);
    expect(ran.stdout).toBe("");
    expect(ran.stderr).toContain("`holdline oxlint prune`");
    expect(repository.read(BASELINE)).toBe('{ "kept": "as it is" }\n');
  });

  test("a second call refuses what the first one wrote", () => {
    repository.write(PROJECT);
    expect(init(PROJECT_REPORT).code).toBe(0);
    const written = repository.read(BASELINE);
    expect(init(PROJECT_REPORT)).toMatchObject({ code: 2, stdout: "" });
    expect(repository.read(BASELINE)).toBe(written);
  });
});

describe("holdline oxlint init refuses a report it cannot trust, with 2, writing nothing", () => {
  test.each([
    { input: "", names: "no Oxlint report on stdin" },
    { input: "{oops", names: "not JSON" },
    { input: '{"files":[]}', names: "not Oxlint's report" },
    { input: reportOf(3), names: "Oxlint linted 3 files; holdline reads the directives of 2" },
    { input: reportOf(1), names: "Oxlint linted 1 file; holdline reads the directives of 2" },
    {
      input: PROJECT_REPORT.replace('"number_of_files"', '"files_count"'),
      names: "`number_of_files`",
    },
    {
      input: PROJECT_REPORT.replace('"filename":"src/a.ts"', '"filename":7'),
      names: "`diagnostics[0].filename`",
    },
  ])("naming $names", ({ input, names }) => {
    repository.write(PROJECT);
    const ran = init(input);
    expect(ran.code).toBe(2);
    expect(ran.stdout).toBe("");
    expect(ran.stderr).toContain(names);
    expect(existsSync(path.join(repository.dir, BASELINE))).toBe(false);
  });

  test("names the Oxlint versions the report schema accepts when a field moved", () => {
    repository.write(PROJECT);
    const ran = init(PROJECT_REPORT.replace('"number_of_files"', '"files_count"'));
    expect(ran.stderr).toContain(holdline.parse["oxlint-report"].accepts);
  });

  test("outside a git repository, naming git", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "holdline-no-repository-"));
    const ran = runHoldline(["oxlint", "init"], { cwd: dir, input: reportOf(0) });
    const wrote = existsSync(path.join(dir, BASELINE));
    rmSync(dir, { recursive: true, force: true });
    expect(ran.code).toBe(2);
    expect(ran.stderr).toContain("git cannot list them here");
    expect(wrote).toBe(false);
  });
});

describe("holdline oxlint init --json", () => {
  test.each([
    { outcome: "a written baseline", project: PROJECT, input: PROJECT_REPORT, code: 0 },
    {
      outcome: "a directive that names no rule",
      project: { "a.ts": "// eslint-disable\n" },
      input: reportOf(1),
      code: 1,
    },
    { outcome: "a refusal", project: PROJECT, input: "{oops", code: 2 },
  ])("answers $outcome with one check-answer and the exit without --json", (row) => {
    repository.write(row.project);
    const ran = init(row.input, ["--json"]);
    rmSync(path.join(repository.dir, BASELINE), { force: true });
    expect(init(row.input).code).toBe(row.code);
    expect(ran.code).toBe(row.code);
    const read = holdline.parseDocument(ran.stdout);
    expect(read).toMatchObject({ ok: true, format: "check-answer", stamp: "0.1.0" });
    expect(read).toHaveProperty("value.ok", row.code === 0);
    expect(ran.stdout.startsWith('{\n  "$schema": ')).toBe(true);
  });

  test("prints, key for key and in order, what holdline writes as a check-answer", () => {
    repository.write(PROJECT);
    const ran = init(PROJECT_REPORT, ["--json"]);
    expect(JSON.stringify(jsonOf(ran.stdout))).toBe(
      JSON.stringify(jsonOf(holdline.write("check-answer", answerOf(ran.stdout)))),
    );
  });
});

describe("holdline --help", () => {
  test("lists the oxlint group, and its help lists init", () => {
    const root = runHoldline(["--help"], { cwd: repository.dir, input: "" });
    expect(root.stdout).toContain("oxlint");
    const group = runHoldline(["oxlint", "--help"], { cwd: repository.dir, input: "" });
    expect(`${group.stdout}${group.stderr}`).toContain("init");
    expect(`${group.stdout}${group.stderr}`).toContain(
      "Write oxlint-baseline.json from Oxlint's report, once",
    );
  });
});
