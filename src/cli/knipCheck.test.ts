// `holdline knip check` run as a project runs it: in a fixture repository, the reports holdline's
// reporter wrote on stdin or in files `--report` names, its exit code, stdout, stderr and the bytes
// of the baseline, which it never changes.
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { fixtureRepository, hashOf } from "../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import {
  BASELINE,
  baselineOf,
  BOTH,
  DEFAULT,
  PRODUCTION,
  THREE,
} from "./testing/knipCheckProject.js";
import { answerOf, finding, reportText } from "./testing/knipReports.js";
import { runHoldline } from "./testing/runHoldline.js";
import type { Ran } from "./testing/runHoldline.js";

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

/** The last line of a failing `check` that grew nothing since HEAD, the base it names. */
const sinceHead = (): string =>
  `✓ nothing grown since HEAD (${hashOf(repository.dir).slice(0, 7)})`;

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
      ["✗ past the baseline", "  package.json  devDependencies  vitest", sinceHead(), ""].join(
        "\n",
      ),
    );
    expect(ran.stderr).toBe("");
  });

  test("on a duplicate export past the baseline, named by its names joined with |", () => {
    repository.write({ [BASELINE]: baselineOf([]) });
    const ran = check([], reportText(["src/dup.ts duplicates a|b"]));
    expect(ran).toStrictEqual({
      code: 1,
      stdout: ["✗ past the baseline", "  src/dup.ts  duplicates  a|b", sinceHead(), ""].join("\n"),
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
      [
        "✗ no longer found — run `holdline knip prune`",
        "  src/gone.ts  exports  gone",
        sinceHead(),
        "",
      ].join("\n"),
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
    expect(ran.stdout).toBe(
      ["✗ without a reason", "  src/b.ts  exports  unusedB", sinceHead(), ""].join("\n"),
    );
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
        sinceHead(),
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
