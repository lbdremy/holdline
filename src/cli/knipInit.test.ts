// `holdline knip init` run as a project runs it: in a fixture repository, the reports holdline's
// reporter wrote on stdin or in files `--report` names, its exit code, stdout, stderr and the
// baseline it writes the real ones.
import { existsSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { fixtureRepository } from "../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import { answerOf, finding, reportText } from "./testing/knipReports.js";
import { runHoldline } from "./testing/runHoldline.js";

const BASELINE = "knip-baseline.json";

const REPORTER = "knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter";

/** The default run's report and the production run's, as the acceptance criteria give them. */
const DEFAULT = reportText(["src/b.ts exports unusedB", "package.json devDependencies vitest"]);
const PRODUCTION = reportText(["src/b.ts exports unusedB", "src/c.ts exports onlyTested"], {
  hintsGiven: false,
});

/** The baseline holding `places`, each `file type name`, in that order, each with the reason
 *  `debt`. */
const baselineOf = (places: readonly string[]): string =>
  holdline.write("knip-baseline", {
    entries: places.map((place) => Object.assign(finding(place), { reason: "debt" })),
  });

/** The baseline the two reports give. */
const THREE = baselineOf([
  "package.json devDependencies vitest",
  "src/b.ts exports unusedB",
  "src/c.ts exports onlyTested",
]);

let repository: FixtureRepository;

beforeEach(() => {
  repository = fixtureRepository();
  repository.write({ "default.json": DEFAULT, "production.json": PRODUCTION });
});

afterEach(() => {
  repository.remove();
});

const init = (
  args: readonly string[],
  input = "",
  terminal = false,
): ReturnType<typeof runHoldline> =>
  runHoldline(["knip", "init", ...args], { cwd: repository.dir, input, terminal });

const written = (): boolean => existsSync(path.join(repository.dir, BASELINE));

describe("holdline knip init on a project without a baseline", () => {
  test("writes one debt entry per finding of both reports, unusedB once", () => {
    const ran = init(["--report", "default.json", "--report", "production.json"], "{oops");
    expect(ran).toStrictEqual({
      code: 0,
      stdout: "✓ wrote knip-baseline.json: 3 entries, each with the reason `debt`\n",
      stderr: "",
    });
    const text = repository.read(BASELINE);
    expect(text).toBe(THREE);
    expect(text).toMatch(
      /^\{\n {2}"\$schema": "https:\/\/unpkg\.com\/@lbdremy\/holdline@0\.1\.0\/json\/knip-baseline\.schema\.json",\n {2}"\$comment": "Written by holdline: the dead code Knip finds/u,
    );
    expect(holdline.parseDocument(text)).toMatchObject({
      ok: true,
      format: "knip-baseline",
      stamp: "0.1.0",
    });
  });

  test("reads one report from a file and one on stdin with --report -", () => {
    const ran = init(["--report", "default.json", "--report", "-"], PRODUCTION);
    expect(ran.code).toBe(0);
    expect(repository.read(BASELINE)).toBe(THREE);
  });

  test("reads stdin alone with no --report", () => {
    expect(init([], DEFAULT).code).toBe(0);
    expect(repository.read(BASELINE)).toBe(
      baselineOf(["package.json devDependencies vitest", "src/b.ts exports unusedB"]),
    );
  });

  test("writes a duplicate export named by its names joined with |, which check then holds", () => {
    const duplicate = reportText(["src/dup.ts duplicates a|b"]);
    expect(init([], duplicate).code).toBe(0);
    expect(repository.read(BASELINE)).toBe(baselineOf(["src/dup.ts duplicates a|b"]));
    repository.commit();
    const checked = runHoldline(["knip", "check", "--base", "HEAD"], {
      cwd: repository.dir,
      input: duplicate,
    });
    expect(checked.code).toBe(0);
    expect(checked.stdout).toMatch(
      /^✓ knip: nothing past the baseline \(1 entry, 1 debt\), nothing grown since HEAD \(\w{7}\)\n$/u,
    );
  });

  test("orders the entries by file, type and name, by code point", () => {
    repository.write({
      "a.json": reportText(["src/a.ts exports a", "src/B.ts exports b"]),
      "b.json": reportText(["package.json dependencies left-pad", "src/a.ts exports a"]),
    });
    expect(init(["--report", "a.json", "--report", "b.json"]).code).toBe(0);
    expect(repository.read(BASELINE)).toBe(
      baselineOf([
        "package.json dependencies left-pad",
        "src/B.ts exports b",
        "src/a.ts exports a",
      ]),
    );
  });
});

describe("holdline knip init refuses", () => {
  test("--report - given twice, with 64, reading no report and writing nothing", () => {
    const ran = init(["--report", "-", "--report", "-"], DEFAULT);
    expect(ran.code).toBe(64);
    expect(ran.stdout).toBe("");
    expect(ran.stderr).toContain("--report - is given twice; stdin holds one report");
    expect(written()).toBe(false);
  });

  test.each([
    { second: "missing.json", files: {}, says: "missing.json does not exist" },
    { second: "broken.json", files: { "broken.json": "{oops" }, says: "broken.json is not JSON" },
    { second: "reports", files: { "reports/a.json": DEFAULT }, says: "reports cannot be read" },
  ])("a second report $second with 2, naming it, writing nothing", ({ second, files, says }) => {
    repository.write(files);
    const ran = init(["--report", "default.json", "--report", second]);
    expect(ran.code).toBe(2);
    expect(ran.stdout).toBe("");
    expect(ran.stderr).toContain(`✗ ${says}`);
    expect(ran.stderr).toContain(REPORTER);
    expect(ran.stderr).not.toContain("unusedB");
    expect(written()).toBe(false);
  });

  test("a terminal on stdin with no --report, with 2, naming the pipe", () => {
    const ran = init([], "", true);
    expect(ran).toStrictEqual({
      code: 2,
      stdout: "",
      stderr: `✗ stdin is a terminal, not a pipe: pipe \`${REPORTER}\` into \`holdline knip init\`\n`,
    });
    expect(written()).toBe(false);
  });

  test("the report of a run whose configuration failed to load, with 2, writing nothing", () => {
    const broken = reportText(["src/b.ts exports unusedB"], { configLoadErrors: true });
    const ran = init(["--report", "default.json", "--report", "-"], broken);
    expect(ran.code).toBe(2);
    expect(ran.stdout).toBe("");
    expect(ran.stderr).toContain(
      "✗ stdin is the report of a Knip run that could not load a configuration file",
    );
    expect(written()).toBe(false);
  });

  test("the production run's report alone, which gives no hint, with 2, naming the default run", () => {
    const ran = init(["--report", "production.json"]);
    expect(ran).toStrictEqual({
      code: 2,
      stdout: "",
      stderr: `✗ no report given had Knip's configuration hints: Knip gives none in a \`--production\` run or with \`--no-config-hints\`, so a hint would pass unseen. Give the default run's report with \`--report\`: run \`${REPORTER} --output-file reports/knip-default.json\`, then \`holdline knip init --report reports/knip-default.json --report -\`.\n`,
    });
    expect(written()).toBe(false);
  });

  test("a report holding a configuration hint, with 2, listing the hints, writing nothing", () => {
    const hinted = reportText(["src/b.ts exports unusedB"], {
      hints: [
        { type: "entry-empty", identifier: "src/nope.ts" },
        { type: "entry-redundant", identifier: "src/index.ts" },
      ],
    });
    const ran = init([], hinted);
    expect(ran).toStrictEqual({
      code: 2,
      stdout: "",
      stderr: [
        "✗ Knip gave a configuration hint, so it is not reading the project as configured; holdline writes no baseline from it.",
        "  entry-empty      src/nope.ts",
        "  entry-redundant  src/index.ts",
        "  Fix Knip's configuration, then run `holdline knip init` again.",
        "",
      ].join("\n"),
    });
    expect(written()).toBe(false);
  });

  test("an existing baseline, with 2, naming prune, its bytes unchanged", () => {
    repository.write({ [BASELINE]: "kept as it is\n" });
    const ran = init(["--report", "default.json"]);
    expect(ran).toStrictEqual({
      code: 2,
      stdout: "",
      stderr:
        "✗ knip-baseline.json exists; `init` writes it once. Run `holdline knip prune` to lower it.\n",
    });
    expect(repository.read(BASELINE)).toBe("kept as it is\n");
  });
});

describe("holdline knip init --json", () => {
  test("prints one knip-answer, $schema first, with the same exit", () => {
    const ran = init(["--json", "--report", "default.json", "--report", "production.json"]);
    expect(ran.code).toBe(0);
    expect(ran.stdout).toMatch(
      /^\{\n {2}"\$schema": "https:\/\/unpkg\.com\/@lbdremy\/holdline@0\.1\.0\/json\/knip-answer\.schema\.json",\n/u,
    );
    expect(holdline.parseDocument(ran.stdout)).toMatchObject({
      ok: true,
      format: "knip-answer",
      value: { tool: "knip", command: "init", ok: true, written: { entries: 3, debt: 3 } },
    });
  });

  test("prints a refusal as one knip-answer, with 2", () => {
    const ran = init(["--json", "--report", "missing.json"]);
    expect(ran.code).toBe(2);
    expect(answerOf(ran.stdout)).toMatchObject({
      tool: "knip",
      ok: false,
      refused: { reason: "report-missing" },
    });
    expect(written()).toBe(false);
  });
});

describe("holdline --help", () => {
  test("lists knip after tsconfig", () => {
    const { stdout } = runHoldline(["--help"], { cwd: repository.dir, input: "" });
    const [oxlint = -1, tsconfig = -1, knip = -1] = ["oxlint", "tsconfig", "knip"].map((name) =>
      stdout.indexOf(`\n  ${name} `),
    );
    expect(oxlint).toBeGreaterThan(0);
    expect(tsconfig).toBeGreaterThan(oxlint);
    expect(knip).toBeGreaterThan(tsconfig);
    expect(stdout).toContain("Holds Knip's findings against knip-baseline.json");
  });
});
