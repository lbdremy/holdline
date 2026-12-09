// holdline knip as a project runs it with the installed Knip: Knip run with @lbdremy/holdline/knip-reporter
// from a built install (`node_modules/@lbdremy/holdline`), its stdout piped into holdline, in both modes.
// Knip runs with an argument list and no shell, and its exit is never read: `--no-exit-code`.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Schema } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { holdline } from "../contracts/holdline.js";
import { buildPackage, ROOT } from "../contracts/testing/builtPackage.js";
import {
  commitFolder,
  KNIP_CONFIG_ERROR_FIXTURE,
  KNIP_FIXTURE,
  KNIP_MODES_FIXTURE,
  recordedInput,
  writeFiles,
} from "./testing/knipFixture.js";
import { runHoldline } from "./testing/runHoldline.js";
import type { Ran } from "./testing/runHoldline.js";

const KNIP = path.join(ROOT, "node_modules/.bin/knip");
const BASELINE = "knip-baseline.json";
const DEFAULT_REPORT = "reports/knip-default.json";
const REPORTER = ["--no-exit-code", "--reporter", "@lbdremy/holdline/knip-reporter"];

const PARSE_LEGACY = {
  file: "src/core/parse.ts",
  type: "exports",
  name: "parseLegacy",
  reason: "debt",
};
const ONLY_TESTED = { file: "src/c.ts", type: "exports", name: "onlyTested", reason: "debt" };

const NAMES = ["knip-baseline", "knip-answer", "knip-report"];

const Dependent = Schema.Struct({
  formats: Schema.Array(Schema.String),
  schemas: Schema.Array(Schema.String),
  read: Schema.Struct({ ok: Schema.Boolean, format: Schema.String, stamp: Schema.String }),
});

/** What Knip printed. */
interface Printed {
  readonly stdout: string;
  readonly stderr: string;
}

/** Runs the installed Knip in `cwd` with `args`, with no shell. */
function knip(cwd: string, args: readonly string[]): Printed {
  const { stdout, stderr } = spawnSync(KNIP, args, { cwd, encoding: "utf8" });
  return { stdout, stderr };
}

/** The default run, its report written to `reports/knip-default.json`. */
function defaultRun(cwd: string): Printed {
  return knip(cwd, [...REPORTER, "--output-file", DEFAULT_REPORT]);
}

/** The production run, its report on stdout. */
function productionRun(cwd: string): Printed {
  return knip(cwd, ["--production", "--strict", ...REPORTER]);
}

describe("holdline knip on the reports of the installed Knip", () => {
  const folders: string[] = [];
  const built = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-knip-e2e-built-")));

  /** A fresh folder holding `files`, with the built package linked as `node_modules/@lbdremy/holdline`. */
  function project(files: Readonly<Record<string, string>>): string {
    const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-knip-e2e-")));
    folders.push(dir);
    writeFiles(dir, files);
    mkdirSync(path.join(dir, "node_modules"));
    mkdirSync(path.join(dir, "node_modules/@lbdremy"), { recursive: true });
    symlinkSync(built, path.join(dir, "node_modules/@lbdremy/holdline"), "dir");
    return dir;
  }

  /** `holdline knip check <args> --base HEAD` in `dir`, committed as it is first. */
  function check(dir: string, args: readonly string[], input: string): Ran {
    commitFolder(dir);
    return runHoldline(["knip", "check", ...args, "--base", "HEAD"], { cwd: dir, input });
  }

  beforeAll(() => {
    buildPackage(built);
  });

  afterAll(() => {
    for (const folder of [built, ...folders]) {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  test("both modes reach init and check through one pipe, and a finding only production gives is compared", () => {
    const dir = project(KNIP_MODES_FIXTURE);
    expect(defaultRun(dir).stderr).toBe("");
    const withReports = ["--report", DEFAULT_REPORT, "--report", "-"];

    const init = runHoldline(["knip", "init", ...withReports], {
      cwd: dir,
      input: productionRun(dir).stdout,
    });
    expect(init.code).toBe(0);
    const baseline = readFileSync(path.join(dir, BASELINE), "utf8");
    expect(baseline).toBe(
      holdline.write("knip-baseline", { entries: [ONLY_TESTED, PARSE_LEGACY] }),
    );

    const checked = check(dir, withReports, productionRun(dir).stdout);
    expect(checked.code).toBe(0);

    writeFileSync(
      path.join(dir, BASELINE),
      holdline.write("knip-baseline", { entries: [PARSE_LEGACY] }),
    );
    const past = check(dir, withReports, productionRun(dir).stdout);
    expect(past.code).toBe(1);
    expect(past.stdout).toMatch(/src\/c\.ts\s+exports\s+onlyTested/u);
  });

  test("the production run gives no hint, so a check given only its report is refused", () => {
    const dir = project(KNIP_FIXTURE);
    writeFileSync(path.join(dir, BASELINE), holdline.write("knip-baseline", { entries: [] }));
    const hinted = knip(dir, REPORTER).stdout;
    const production = productionRun(dir).stdout;
    expect(holdline.parse["knip-report"](hinted)).toMatchObject({
      ok: true,
      value: {
        hints: [{ type: "entry-empty", identifier: "src/nope.ts" }],
        hintsGiven: true,
        configLoadErrors: false,
      },
    });
    expect(holdline.parse["knip-report"](production)).toMatchObject({
      ok: true,
      value: { hints: [], hintsGiven: false, configLoadErrors: false },
    });
    const checked = check(dir, ["--json"], production);
    expect(checked.code).toBe(2);
    expect(holdline.parse["knip-answer"](checked.stdout)).toMatchObject({
      ok: true,
      value: { refused: { reason: "hints-unseen" } },
    });
    writeFileSync(path.join(dir, "production.json"), production);
    const both = check(dir, ["--report", "production.json", "--report", "-"], hinted);
    expect(both.code).toBe(1);
    expect(both.stdout).toContain("entry-empty");
  });

  test("a configuration that fails to load: Knip exits 2 with --no-exit-code, and check refuses", () => {
    const dir = project(KNIP_CONFIG_ERROR_FIXTURE);
    writeFileSync(path.join(dir, BASELINE), holdline.write("knip-baseline", { entries: [] }));
    const run = spawnSync(KNIP, REPORTER, { cwd: dir, encoding: "utf8" });
    expect(run.status).toBe(2);
    expect(run.stderr).toContain("Error loading vitest.config.ts");
    expect(holdline.parse["knip-report"](run.stdout)).toMatchObject({
      ok: true,
      value: { configLoadErrors: true },
    });
    const checked = check(dir, ["--json"], run.stdout);
    expect(checked.code).toBe(2);
    expect(holdline.parse["knip-answer"](checked.stdout)).toMatchObject({
      ok: true,
      value: { refused: { reason: "config-load-errors" } },
    });
  });

  test("a line moved above an export changes neither Knip's report nor check's verdict", () => {
    const dir = project(KNIP_MODES_FIXTURE);
    writeFileSync(
      path.join(dir, BASELINE),
      holdline.write("knip-baseline", {
        entries: [
          { file: "src/core/parse.ts", type: "exports", name: "parseLegacy", reason: "debt" },
        ],
      }),
    );
    const before = knip(dir, REPORTER).stdout;
    const checkBefore = check(dir, [], before);
    writeFileSync(
      path.join(dir, "src/core/parse.ts"),
      `${"// a line\n".repeat(10)}export const parseLegacy = 1;\n`,
    );
    const after = knip(dir, REPORTER).stdout;
    const checkAfter = check(dir, [], after);
    expect(before).toContain("parseLegacy");
    expect(after).toBe(before);
    expect({ before: checkBefore.code, after: checkAfter.code }).toStrictEqual({
      before: 0,
      after: 0,
    });
  });

  test("a report written with --output-file is read by check with --report <file>", () => {
    const dir = project(KNIP_MODES_FIXTURE);
    const written = defaultRun(dir);
    expect(written).toStrictEqual({ stdout: "", stderr: "" });
    const init = runHoldline(["knip", "init", "--report", DEFAULT_REPORT], {
      cwd: dir,
      input: "",
    });
    expect(init.code).toBe(0);
    const checked = check(dir, ["--report", DEFAULT_REPORT], "");
    expect({ code: checked.code, stderr: checked.stderr }).toStrictEqual({ code: 0, stderr: "" });
  });

  test("a reporter input missing issues.exports prints nothing, and check refuses the empty input", () => {
    const dir = project(KNIP_FIXTURE);
    const input = recordedInput();
    const caller = `
const { default: knipReporter } = await import("@lbdremy/holdline/knip-reporter");
const input = ${JSON.stringify(input)};
delete input.issues.exports;
await knipReporter({ ...input, write: (text) => { process.stdout.write(text); } });
`;
    const reporter = spawnSync(process.execPath, ["--input-type=module", "-e", caller], {
      cwd: dir,
      encoding: "utf8",
    });
    expect(reporter.stdout).toBe("");
    expect(reporter.stderr).toContain("issues.exports");
    const checked = check(dir, [], reporter.stdout);
    expect(checked.code).toBe(2);
    expect(checked.stderr).toMatch(/empty/iu);
  });

  test("the built install lists the three knip formats, resolves their schemas and reads init's baseline", () => {
    const dir = project(KNIP_MODES_FIXTURE);
    defaultRun(dir);
    const init = runHoldline(["knip", "init", "--report", DEFAULT_REPORT], {
      cwd: dir,
      input: "",
    });
    expect(init.code).toBe(0);
    const caller = `
import { readFileSync } from "node:fs";
const { parseDocument, formats } = await import("@lbdremy/holdline/schemas");
const read = parseDocument(readFileSync(${JSON.stringify(BASELINE)}, "utf8"));
console.log(JSON.stringify({
  formats: formats.map((format) => format.name),
  schemas: ${JSON.stringify(NAMES)}.map((name) =>
    import.meta.resolve("@lbdremy/holdline/json/" + name + ".schema.json")),
  read: { ok: read.ok, format: read.format, stamp: read.stamp },
}));
`;
    const dependent = spawnSync(process.execPath, ["--input-type=module", "-e", caller], {
      cwd: dir,
      encoding: "utf8",
    });
    expect(dependent.stderr).toBe("");
    const answer = Schema.decodeUnknownSync(Dependent)(JSON.parse(dependent.stdout));
    expect(answer.formats).toStrictEqual(expect.arrayContaining(NAMES));
    expect(answer.read).toStrictEqual({ ok: true, format: "knip-baseline", stamp: "0.1.0" });
    for (const url of answer.schemas) {
      expect(existsSync(new URL(url))).toBe(true);
    }
  });
});
