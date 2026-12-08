// `holdline knip check` run as a project runs it: in a fixture repository, the reports holdline's
// reporter wrote on stdin or in files `--report` names, its exit code, stdout, stderr and the bytes
// of the baseline, which it never changes.
import { rmSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { fixtureRepository } from "../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import { answerOf, finding, reportText } from "./testing/knipReports.js";
import { REPORTER, untrusted } from "./testing/knipUntrusted.js";
import { runHoldline } from "./testing/runHoldline.js";
import type { Ran } from "./testing/runHoldline.js";

const BASELINE = "knip-baseline.json";

/** The default run's report and the production run's. */
const DEFAULT = reportText(["src/b.ts exports unusedB", "package.json devDependencies vitest"]);
const PRODUCTION = reportText(["src/b.ts exports unusedB", "src/c.ts exports onlyTested"], {
  hintsGiven: false,
});

/** The baseline holding `places`, each `file type name`, with the reason `debt` unless given. */
const baselineOf = (places: readonly string[], reason = "debt"): string =>
  holdline.write("knip-baseline", {
    entries: places.map((place) => Object.assign(finding(place), { reason })),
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
  repository.write({ "default.json": DEFAULT, "production.json": PRODUCTION, [BASELINE]: THREE });
});

afterEach(() => {
  repository.remove();
});

/** Commits the project, then runs `check --base HEAD`. */
const check = (args: readonly string[], input = "", terminal = false): Ran => {
  repository.commit();
  return runHoldline(["knip", "check", ...args, "--base", "HEAD"], {
    cwd: repository.dir,
    input,
    terminal,
  });
};

const BOTH = ["--report", "default.json", "--report", "production.json"];

describe("holdline knip check passes", () => {
  test("when the baseline holds exactly the two reports' findings, its bytes unchanged", () => {
    const ran = check(BOTH, "{oops");
    expect([ran.code, ran.stderr]).toStrictEqual([0, ""]);
    expect(ran.stdout).toContain("(3 entries, 3 debt), nothing grown since HEAD (");
    expect(repository.read(BASELINE)).toBe(THREE);
  });

  test("with the report piped in, or given with --report while stdin holds {oops", () => {
    repository.write({
      [BASELINE]: baselineOf(["package.json devDependencies vitest", "src/b.ts exports unusedB"]),
    });
    const piped = check([], DEFAULT);
    const given = check(["--report", "default.json"], "{oops");
    expect(piped.code).toBe(0);
    // Each `check` commits, so the two runs name two commits.
    expect(given.stdout.replace(/\(\w{7}\)/u, "")).toBe(piped.stdout.replace(/\(\w{7}\)/u, ""));
    expect(given.stderr).toBe(piped.stderr);
    expect(piped.stdout).toContain("(2 entries, 2 debt), nothing grown since HEAD (");
  });
});

describe("holdline knip check fails", () => {
  test("on a finding past the baseline", () => {
    repository.write({ [BASELINE]: baselineOf(["src/b.ts exports unusedB"]) });
    const ran = check(["--report", "default.json"]);
    expect(ran.code).toBe(1);
    expect(ran.stdout).toBe(
      ["✗ past the baseline", "  package.json  devDependencies  vitest", ""].join("\n"),
    );
    expect(ran.stderr).toBe("");
  });

  test("on a duplicate export past the baseline, named by its names joined with |", () => {
    repository.write({ [BASELINE]: baselineOf([]) });
    const ran = check([], reportText(["src/dup.ts duplicates a|b"]));
    expect(ran).toStrictEqual({
      code: 1,
      stdout: ["✗ past the baseline", "  src/dup.ts  duplicates  a|b", ""].join("\n"),
      stderr: "",
    });
  });

  test("on an entry no longer found, naming holdline knip prune", () => {
    repository.write({
      [BASELINE]: baselineOf([
        "package.json devDependencies vitest",
        "src/b.ts exports unusedB",
        "src/gone.ts exports gone",
      ]),
    });
    const ran = check(["--report", "default.json"]);
    expect(ran.code).toBe(1);
    expect(ran.stdout).toBe(
      ["✗ no longer found — run `holdline knip prune`", "  src/gone.ts  exports  gone", ""].join(
        "\n",
      ),
    );
  });

  test("on an entry whose reason is blank", () => {
    repository.write({
      [BASELINE]: holdline.write("knip-baseline", {
        entries: [
          { ...finding("package.json devDependencies vitest"), reason: "test runner" },
          { ...finding("src/b.ts exports unusedB"), reason: "  " },
        ],
      }),
    });
    const ran = check(["--report", "default.json"]);
    expect(ran.code).toBe(1);
    expect(ran.stdout).toBe(["✗ without a reason", "  src/b.ts  exports  unusedB", ""].join("\n"));
  });

  test("once per hint the reports give, whatever the baseline holds", () => {
    const first = reportText(["src/b.ts exports unusedB"], {
      hints: [{ type: "entry-empty", identifier: "src/nope.ts" }],
    });
    const second = reportText(["src/b.ts exports unusedB"], {
      hints: [
        { type: "entry-empty", identifier: "src/nope.ts" },
        { type: "entry-redundant", identifier: "src/index.ts" },
      ],
    });
    repository.write({
      "first.json": first,
      "second.json": second,
      [BASELINE]: baselineOf(["src/b.ts exports unusedB"]),
    });
    const ran = check(["--report", "first.json", "--report", "second.json"]);
    expect(ran.code).toBe(1);
    expect(ran.stdout).toBe(
      [
        "✗ a configuration hint — fix Knip's configuration",
        "  entry-empty      src/nope.ts",
        "  entry-redundant  src/index.ts",
        "",
      ].join("\n"),
    );
  });

  test("with every failure in one --json answer", () => {
    repository.write({
      "report.json": reportText(["src/new.ts exports fresh"], {
        hints: [{ type: "entry-empty", identifier: "src/nope.ts" }],
        reported: ["exports"],
      }),
      [BASELINE]: holdline.write("knip-baseline", {
        entries: [
          { ...finding("src/gone.ts exports gone"), reason: "debt" },
          { ...finding("src/blank.ts exports blank"), reason: " " },
        ],
      }),
    });
    const ran = check(["--json", "--report", "report.json"]);
    expect(ran.code).toBe(1);
    expect(answerOf(ran.stdout)).toMatchObject({
      command: "check",
      ok: false,
      past: [finding("src/new.ts exports fresh")],
      stale: [
        { ...finding("src/blank.ts exports blank"), reason: " " },
        { ...finding("src/gone.ts exports gone"), reason: "debt" },
      ],
      unreasoned: [finding("src/blank.ts exports blank")],
      hints: [{ type: "entry-empty", identifier: "src/nope.ts" }],
      baseline: { entries: 2, debt: 1 },
    });
  });
});

describe("holdline knip check refuses", () => {
  const WITHOUT_DEV = reportText(["src/b.ts exports unusedB"], {
    reported: ["exports", "files"],
  });

  test("an entry whose issue type no report reports, then passes once one does", () => {
    repository.write({ "no-dev.json": WITHOUT_DEV });
    const alone = check(["--report", "no-dev.json"]);
    expect(alone.code).toBe(2);
    expect(alone.stdout).toBe("");
    expect(alone.stderr).toContain("holds 1 devDependencies entry");
    expect(alone.stderr).toContain("no report given reports devDependencies");
    const both = check(["--report", "no-dev.json", "--report", "default.json"], "");
    expect(both.code).toBe(1);
    const covered = check([...BOTH, "--report", "no-dev.json"]);
    expect(covered.code).toBe(0);
  });

  test("the production run's report alone, which gives no hint, naming the default run", () => {
    const ran = check(["--report", "production.json"]);
    expect(ran.code).toBe(2);
    expect(ran.stdout).toBe("");
    expect(ran.stderr).toContain("✗ no report given had Knip's configuration hints");
    expect(ran.stderr).toContain(
      "knip --no-exit-code --reporter holdline/knip-reporter --output-file reports/knip-default.json",
    );
    expect(answerOf(check(["--json"], PRODUCTION).stdout).refused?.reason).toBe("hints-unseen");
    expect(repository.read(BASELINE)).toBe(THREE);
  });

  test.each(untrusted("default.json"))("$label", ({ args, input, terminal, files, says }) => {
    repository.write(files);
    const ran = check(args, input, terminal);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr.startsWith(`✗ ${says}`)).toBe(true);
    expect(ran.stderr).toContain(REPORTER);
    expect(ran.stderr).not.toContain("unusedB");
    expect(repository.read(BASELINE)).toBe(THREE);
  });

  test("--report - given twice: 64, before any report is read", () => {
    const ran = check(["--report", "-", "--report", "-"], DEFAULT);
    expect(ran).toMatchObject({ code: 64, stdout: "" });
    expect(ran.stderr).toContain("--report - is given twice; stdin holds one report");
    expect(repository.read(BASELINE)).toBe(THREE);
  });

  test("a missing baseline, naming init", () => {
    rmSync(path.join(repository.dir, BASELINE));
    const missing = check(["--report", "default.json"]);
    expect(missing.code).toBe(2);
    expect(missing.stdout).toBe("");
    expect(missing.stderr).toContain("no knip-baseline.json to compare with");
    expect(missing.stderr).toContain("holdline knip init");
  });

  test("a baseline stamped 0.5.0, one with a number for a name, and one with a repeated entry", () => {
    const stamped = (entries: unknown, version = "0.1.0"): string =>
      JSON.stringify({
        $schema: `https://unpkg.com/holdline@${version}/json/knip-baseline.schema.json`,
        entries,
      });
    const entry = { ...finding("src/b.ts exports unusedB"), reason: "debt" };
    const cases = [
      { text: stamped([], "0.5.0"), reason: "baseline-unreadable", says: "newer-release" },
      {
        text: stamped([entry, { ...entry, name: 3 }]),
        reason: "baseline-unreadable",
        says: "entries[1].name",
      },
      {
        text: stamped([entry, entry]),
        reason: "duplicate-entries",
        says: "src/b.ts exports unusedB",
      },
    ];
    for (const { text, reason, says } of cases) {
      repository.write({ [BASELINE]: text });
      const ran = check(["--report", "default.json"]);
      expect(ran.code).toBe(2);
      expect(ran.stdout).toBe("");
      expect(ran.stderr).toContain(says);
      expect(answerOf(check(["--json", "--report", "default.json"]).stdout).refused?.reason).toBe(
        reason,
      );
      expect(repository.read(BASELINE)).toBe(text);
    }
  });
});

describe("holdline knip check --json", () => {
  test("prints the same exit for a pass, a failure and a refusal, in a knip-answer", () => {
    const passed = check(["--json", ...BOTH]);
    expect(passed.code).toBe(0);
    expect(holdline.parseDocument(passed.stdout)).toMatchObject({
      ok: true,
      format: "knip-answer",
      value: { command: "check", ok: true, baseline: { entries: 3, debt: 3 } },
    });
    repository.write({ [BASELINE]: baselineOf([]) });
    const failed = check(["--json", "--report", "default.json"]);
    expect(failed.code).toBe(1);
    expect(answerOf(failed.stdout)).toMatchObject({
      ok: false,
      past: [finding("package.json devDependencies vitest"), finding("src/b.ts exports unusedB")],
    });
    const refused = check(["--json", "--report", "missing.json"]);
    expect(refused.code).toBe(2);
    expect(answerOf(refused.stdout)).toMatchObject({ refused: { reason: "report-missing" } });
  });
});
