// `holdline oxlint raise` run as a project runs it: in a fixture repository whose HEAD holds a
// baseline, Oxlint's report on stdin, its exit code, stdout, stderr and the baseline's bytes the
// real ones. One `describe` per acceptance criterion; its refusals are in
// oxlintRaiseRefusals.test.ts, and what it does to git in oxlintRaiseGit.test.ts.
import { execFileSync } from "node:child_process";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { hashOf } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import { answerOf, diagnostic, reportOf } from "./testing/oxlintReports.js";
import {
  BASELINE,
  COMMIT_LINE,
  KEPT,
  OLD,
  RAISED,
  REPORT,
  baselineOf,
  consoleEntry,
  evalEntry,
  raiseProject,
} from "./testing/oxlintRaiseProject.js";
import type { RaiseProject } from "./testing/oxlintRaiseProject.js";

const ROWS = [
  "  src/a.ts    no-debugger  diagnostic  1 → 2",
  "  src/b.ts    no-console   diagnostic  0 → 1, new",
  "  src/c.ts    no-eval      line        0 → 1, new",
  "! no longer found, kept: a rule renamed or turned off? `prune` drops them once the raise is on the base",
  "  src/old.ts  no-alert     diagnostic  1 → 0",
];

const CLOSING = [
  "→ format oxlint-baseline.json as the project does; `check --base` reports the raise as grown until it lands on the base",
  COMMIT_LINE,
];

let project: RaiseProject;

beforeEach(() => {
  project = raiseProject();
});

afterEach(() => {
  project.repository.remove();
});

/** The header of the fixture's raise: with `--reason`, every added entry takes it; without, one
 *  takes `debt` and `src/c.ts` its directive's own. */
const header = (reason?: string): string =>
  `✓ raised oxlint-baseline.json from HEAD (${project.short()}): 2 added, 1 raised, ${
    reason === undefined
      ? "the added: 1 with the reason `debt`, 1 with their directives' own"
      : `the added with the reason \`${reason}\``
  }`;

describe("ac-oxlint-raise: accepts what is past HEAD's baseline, keeping every entry and reason", () => {
  test("writes the raise, and says what it added, raised and found gone, then what is left to do", () => {
    project.commit();
    expect(project.raise()).toStrictEqual({
      code: 0,
      stdout: [header(), ...ROWS, ...CLOSING, ""].join("\n"),
      stderr: "",
    });
    expect(project.repository.read(BASELINE)).toBe(RAISED);
  });
});

describe("ac-oxlint-directive-reason: an added entry takes its directive's reason", () => {
  test("without --reason, the directive's text after ` -- `", () => {
    project.commit();
    expect(project.raise().code).toBe(0);
    expect(project.repository.read(BASELINE)).toContain('"reason": "prints the usage"');
  });
});

describe("ac-reason-flag: --reason names every added entry and no raised one", () => {
  test("the added entries take the text, the raised one keeps its own", () => {
    project.commit();
    const reason = "Turned on 2026-12; cleared module by module.";
    const ran = project.raise(REPORT, ["--reason", reason]);
    expect(ran.code).toBe(0);
    expect(ran.stdout.split("\n")[0]).toBe(header(reason));
    expect(project.repository.read(BASELINE)).toBe(
      baselineOf({ ...KEPT, count: 2 }, consoleEntry(reason), evalEntry(reason), OLD),
    );
  });
});

describe("ac-gone: an entry found 0 times is kept and named", () => {
  test("in the file, under the warning, and in raised.gone", () => {
    project.commit();
    const ran = project.raise(REPORT, ["--json"]);
    expect(ran.code).toBe(0);
    expect(answerOf(ran.stdout).raised?.gone).toStrictEqual([
      { file: "src/old.ts", rule: "no-alert", kind: "diagnostic", baseline: 1, found: 0 },
    ]);
    expect(project.repository.read(BASELINE)).toContain('"file": "src/old.ts"');
  });
});

describe("ac-nothing: with nothing past, nothing is raised", () => {
  test("says so, names the gone entry, prints no closing line and leaves the file", () => {
    project.commit(RAISED);
    expect(project.raise()).toStrictEqual({
      code: 0,
      stdout: [
        `✓ nothing past oxlint-baseline.json at HEAD (${project.short()}): nothing raised`,
        "! no longer found, kept: a rule renamed or turned off? `prune` drops them once the raise is on the base",
        "  src/old.ts  no-alert  diagnostic  1 → 0",
        "",
      ].join("\n"),
      stderr: "",
    });
    expect(project.repository.read(BASELINE)).toBe(RAISED);
  });
});

describe("ac-rerun: a raise run again over the formatted raise leaves the formatter's bytes", () => {
  test("same rows, exit 0, the file as formatted", () => {
    project.commit();
    const first = project.raise();
    expect(first.code).toBe(0);
    const formatted = `${JSON.stringify(JSON.parse(project.repository.read(BASELINE)), null, 4)}\n`;
    expect(formatted).not.toBe(RAISED);
    project.repository.write({ [BASELINE]: formatted });
    expect(project.raise()).toStrictEqual(first);
    expect(project.repository.read(BASELINE)).toBe(formatted);
  });
});

describe("ac-ruleless: a directive that names no rule fails the run, the rest written", () => {
  test("exit 1, its file and line named, the added entries written, and no commit offered", () => {
    project.commit();
    project.repository.write({ "src/d.ts": "// eslint-disable-next-line\nalert(1);\n" });
    project.repository.commit();
    const ran = project.raise(reportOf(4, [diagnostic("src/b.ts", "eslint(no-console)", "error")]));
    expect(ran.code).toBe(1);
    expect(ran.stdout).toContain("✗ a directive that names no rule");
    expect(ran.stdout).toContain("src/d.ts:1");
    expect(ran.stdout).not.toContain("git commit");
    expect(ran.stdout.trimEnd().split("\n").at(-1)).toBe(
      "→ name the rules of each directive above, or remove it, then restore the file (`git restore oxlint-baseline.json`) and run `holdline oxlint raise` again",
    );
    expect(project.repository.read(BASELINE)).toBe(
      baselineOf(KEPT, consoleEntry("debt"), evalEntry("prints the usage"), OLD),
    );
  });
});

describe("ac-ruleless: the step the ruleless run names is the one that succeeds", () => {
  test("named, restored and raised again, the raise passes and offers its commit", () => {
    project.commit();
    project.repository.write({ "src/d.ts": "// eslint-disable-next-line\nalert(1);\n" });
    project.repository.commit();
    const report = reportOf(4, [diagnostic("src/b.ts", "eslint(no-console)", "error")]);
    expect(project.raise(report).code).toBe(1);
    project.repository.write({
      "src/d.ts": "// eslint-disable-next-line no-alert -- the legacy prompt\nalert(1);\n",
    });
    expect(project.raise(report, ["--json"]).code).toBe(2);
    execFileSync("git", ["restore", BASELINE], { cwd: project.repository.dir });
    const ran = project.raise(report);
    expect(ran.code).toBe(0);
    expect(ran.stdout.trimEnd().split("\n").at(-1)).toMatch(
      /^ {2}git commit -m 'chore\(oxlint\): raise /u,
    );
  });
});

/** A row of the answer: an entry's key, its count in HEAD's baseline and the count found. */
const counted = (
  key: readonly [string, string, string],
  baseline: number,
  found: number,
): object => ({
  file: key[0],
  rule: key[1],
  kind: key[2],
  baseline,
  found,
});

describe("ac-json: raise --json answers a check-answer at 0.2.0", () => {
  test("with command raise and the raise under raised", () => {
    project.commit();
    const ran = project.raise(REPORT, ["--json"]);
    expect(ran.code).toBe(0);
    expect(holdline.parseDocument(ran.stdout)).toMatchObject({
      ok: true,
      format: "check-answer",
      stamp: "0.2.0",
    });
    expect(answerOf(ran.stdout)).toStrictEqual({
      tool: "oxlint",
      command: "raise",
      ok: true,
      past: [],
      stale: [],
      unreasoned: [],
      ruleless: [],
      baseline: { entries: 4, debt: 2 },
      raised: {
        from: { ref: "HEAD", commit: hashOf(project.repository.dir) },
        reason: "debt",
        added: [
          { ...counted(["src/b.ts", "no-console", "diagnostic"], 0, 1), reason: "debt" },
          { ...counted(["src/c.ts", "no-eval", "line"], 0, 1), reason: "prints the usage" },
        ],
        raised: [counted(["src/a.ts", "no-debugger", "diagnostic"], 1, 2)],
        gone: [counted(["src/old.ts", "no-alert", "diagnostic"], 1, 0)],
      },
    });
  });
});
