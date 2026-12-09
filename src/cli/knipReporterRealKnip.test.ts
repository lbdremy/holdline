// @lbdremy/holdline/knip-reporter as Knip meets it: the package built and installed as the fixture's
// `node_modules/@lbdremy/holdline`, and the installed Knip loading the reporter by its name. Then the same
// built reporter, imported in a fresh Node process and called with an input whose field moved.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { holdline } from "../contracts/holdline.js";
import { KNIP_ACCEPTS } from "../contracts/knipReporterInput.js";
import { buildPackage, ROOT } from "../contracts/testing/builtPackage.js";
import { KNIP_FIXTURE, recordedInput, writeFiles } from "./testing/knipFixture.js";

const KNIP = path.join(ROOT, "node_modules/.bin/knip");

const FINDINGS = [
  { file: "package.json", type: "dependencies", name: "left-pad" },
  { file: "src/a.ts", type: "unlisted", name: "lodash" },
  { file: "src/a.ts", type: "unresolved", name: "./missing.js" },
  { file: "src/b.ts", type: "exports", name: "unusedB" },
  { file: "src/dup.ts", type: "duplicates", name: "a|b" },
  { file: "src/dup.ts", type: "exports", name: "b" },
  { file: "src/orphan.ts", type: "files", name: "src/orphan.ts" },
  { file: "src/shapes.ts", type: "enumMembers", name: "Color.Teal" },
];

/** What a call printed, and how it ended. */
interface Ran {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** Runs `command` with `args` in `cwd`, with no shell. */
function ran(command: string, args: readonly string[], cwd: string): Ran {
  const { status, stdout, stderr } = spawnSync(command, args, { cwd, encoding: "utf8" });
  return { status, stdout, stderr };
}

/** The knip-report `text` holds, or the failure that names why it is not one. */
function reportOf(text: string): unknown {
  const read = holdline.parse["knip-report"](text);
  return read.ok ? read.value : read.failure;
}

/** A dependent that imports the built reporter and calls it with the recording, `issues.exports`
 *  removed, and a `write` that records its calls into `calls.json`. */
function movedInputCaller(): string {
  const recorded = recordedInput();
  return `
import { writeFileSync } from "node:fs";
const { default: knipReporter } = await import("@lbdremy/holdline/knip-reporter");
const input = ${JSON.stringify(recorded)};
delete input.issues.exports;
const calls = [];
await knipReporter({ ...input, write: (text) => { calls.push(text); } });
writeFileSync("calls.json", JSON.stringify(calls));
`;
}

describe("the installed Knip, loading @lbdremy/holdline/knip-reporter from a built install", () => {
  // Real, since Node and Knip resolve a module to its real path and the temporary folder may be a
  // link.
  const built = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-knip-built-")));
  const fixture = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-knip-fixture-")));

  beforeAll(() => {
    buildPackage(built);
    writeFiles(fixture, KNIP_FIXTURE);
    mkdirSync(path.join(fixture, "node_modules"));
    mkdirSync(path.join(fixture, "node_modules/@lbdremy"), { recursive: true });
    symlinkSync(built, path.join(fixture, "node_modules/@lbdremy/holdline"), "dir");
  });

  afterAll(() => {
    rmSync(built, { recursive: true, force: true });
    rmSync(fixture, { recursive: true, force: true });
  });

  test("prints one stamped knip-report naming each finding by file, type and name", () => {
    const { status, stdout, stderr } = ran(
      KNIP,
      ["--no-exit-code", "--reporter", "@lbdremy/holdline/knip-reporter"],
      fixture,
    );
    expect({ status, stderr }).toStrictEqual({ status: 0, stderr: "" });
    expect(stdout.endsWith("}\n")).toBe(true);
    const parsed: unknown = JSON.parse(stdout);
    expect(parsed).toMatchObject({
      $schema: "https://unpkg.com/@lbdremy/holdline@0.1.0/json/knip-report.schema.json",
    });
    expect(reportOf(stdout)).toMatchObject({
      findings: FINDINGS,
      hints: [{ type: "entry-empty", identifier: "src/nope.ts" }],
      hintsGiven: true,
      configLoadErrors: false,
    });
    expect(stdout).not.toContain("UnusedType");
    expect(stdout).not.toMatch(/"(?:line|col|pos)"/u);
  });

  test("with --no-config-hints, prints the same findings, no hint, and that the run gave none", () => {
    const { status, stdout } = ran(
      KNIP,
      ["--no-exit-code", "--no-config-hints", "--reporter", "@lbdremy/holdline/knip-reporter"],
      fixture,
    );
    expect(status).toBe(0);
    expect(reportOf(stdout)).toMatchObject({
      findings: FINDINGS,
      hints: [],
      hintsGiven: false,
      configLoadErrors: false,
    });
  });

  test("with --output-file, writes the report to the file and nothing to stdout", () => {
    const file = "reports/knip-default.json";
    const { status, stdout } = ran(
      KNIP,
      ["--no-exit-code", "--reporter", "@lbdremy/holdline/knip-reporter", "--output-file", file],
      fixture,
    );
    expect({ status, stdout }).toStrictEqual({ status: 0, stdout: "" });
    expect(reportOf(readFileSync(path.join(fixture, file), "utf8"))).toMatchObject({
      findings: FINDINGS,
      hints: [{ type: "entry-empty", identifier: "src/nope.ts" }],
    });
  });

  test("called with a moved input, writes nothing and names the field on stderr", () => {
    const { status, stdout, stderr } = ran(
      process.execPath,
      ["--input-type=module", "-e", movedInputCaller()],
      fixture,
    );
    expect({ status, stdout }).toStrictEqual({ status: 0, stdout: "" });
    expect(readFileSync(path.join(fixture, "calls.json"), "utf8")).toBe("[]");
    expect(stderr).toContain("issues.exports");
    expect(stderr).toContain(KNIP_ACCEPTS);
  });
});
