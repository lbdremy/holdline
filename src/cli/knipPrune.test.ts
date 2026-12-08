// `holdline knip prune` run as a project runs it: in a fixture repository with committed baselines,
// the reports holdline's reporter wrote on stdin or in files `--report` names, its exit code,
// stdout, stderr and the baseline's bytes the real ones.
import { rmSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { fixtureRepository, git, hashOf } from "../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import { answerOf, finding, reportText } from "./testing/knipReports.js";
import { REPORTER, untrusted } from "./testing/knipUntrusted.js";
import { runHoldline } from "./testing/runHoldline.js";
import type { Ran } from "./testing/runHoldline.js";

const BASELINE = "knip-baseline.json";

/** The baseline holding `places`, each `file type name`, with its reason, `debt` unless given. */
const baselineOf = (places: readonly (readonly [string, string?])[]): string =>
  holdline.write("knip-baseline", {
    entries: places.map(([place, reason = "debt"]) => Object.assign(finding(place), { reason })),
  });

const KEPT = "src/b.ts exports unusedB";
const TESTED = "src/c.ts exports onlyTested";
const STALE = "src/gone.ts exports gone";
const HELD = baselineOf([[KEPT, "used by tests"], [TESTED, "a reason"], [STALE]]);
const PRUNED = baselineOf([
  [KEPT, "used by tests"],
  [TESTED, "a reason"],
]);

/** A report of the two findings that remain and a new one the baseline does not hold. */
const REPORT = reportText([KEPT, TESTED, "src/new.ts exports fresh"]);

let repository: FixtureRepository;

beforeEach(() => {
  repository = fixtureRepository();
});

afterEach(() => {
  repository.remove();
});

/** Writes and commits the baseline, unless `null`. */
function project(baseline: string | null): void {
  repository.write(baseline === null ? { "src/a.ts": "" } : { [BASELINE]: baseline });
  repository.commit();
}

/** Runs `holdline knip <command> --base HEAD`, unless `args` name another base. */
const knip = (command: string, input: string, args: readonly string[] = []): Ran =>
  runHoldline(["knip", command, ...args, ...(args.includes("--base") ? [] : ["--base", "HEAD"])], {
    cwd: repository.dir,
    input,
  });

const prune = (input = REPORT, args: readonly string[] = []): Ran => knip("prune", input, args);

describe("holdline knip prune drops what no finding matches", () => {
  test("one stale entry dropped, two kept with their reasons, a new finding not added", () => {
    project(HELD);
    expect(prune()).toStrictEqual({
      code: 0,
      stdout: [
        "✓ pruned knip-baseline.json from HEAD: 1 dropped",
        "  src/gone.ts  exports  gone",
        "",
      ].join("\n"),
      stderr: "",
    });
    expect(repository.read(BASELINE)).toBe(PRUNED);
    const checked = knip("check", REPORT);
    expect(checked.code).toBe(1);
    expect(checked.stdout).toBe(
      [
        "✗ past the baseline",
        "  src/new.ts  exports  fresh",
        `✓ nothing grown since HEAD (${hashOf(repository.dir).slice(0, 7)})`,
        "",
      ].join("\n"),
    );
  });

  test("the file is written with $schema and $comment first", () => {
    project(HELD);
    prune();
    const text = repository.read(BASELINE);
    const schema = text.indexOf('"$schema"');
    const comment = text.indexOf('"$comment"');
    expect(schema).toBeGreaterThanOrEqual(0);
    expect(comment).toBeGreaterThan(schema);
    expect(text.indexOf('"entries"')).toBeGreaterThan(comment);
  });

  test("an entry added by hand to the working copy and not committed is erased", () => {
    project(PRUNED);
    repository.write({ [BASELINE]: baselineOf([[KEPT], [TESTED], ["src/hand.ts exports hand"]]) });
    expect(prune().code).toBe(0);
    expect(repository.read(BASELINE)).toBe(PRUNED);
  });

  test("--base main writes HEAD's entries without the one HEAD lacks, and none HEAD lacks", () => {
    project(HELD);
    git(repository.dir, ["switch", "--quiet", "--create", "work"]);
    repository.write({ [BASELINE]: baselineOf([[KEPT, "used by tests"]]) });
    repository.commit();
    const ran = prune(REPORT, ["--base", "main"]);
    expect(ran).toStrictEqual({
      code: 0,
      stdout: "✓ pruned knip-baseline.json from main: 0 dropped\n",
      stderr: "",
    });
    expect(repository.read(BASELINE)).toBe(baselineOf([[KEPT, "used by tests"]]));
  });

  test("reports read from files, stdin given too, and the same answer under --json", () => {
    project(HELD);
    repository.write({ "default.json": REPORT });
    const ran = knip("prune", REPORT, ["--json", "--report", "default.json", "--report", "-"]);
    expect(ran.code).toBe(0);
    expect(answerOf(ran.stdout)).toMatchObject({
      command: "prune",
      ok: true,
      past: [],
      stale: [],
      baseline: { entries: 3, debt: 1 },
      pruned: { base: "HEAD", dropped: [{ ...finding(STALE), reason: "debt" }] },
    });
    expect(repository.read(BASELINE)).toBe(PRUNED);
  });
});

describe("holdline knip prune refuses, writing nothing", () => {
  test("a report holding a hint, on a baseline with a stale entry: 2", () => {
    project(HELD);
    const hinted = reportText([KEPT, TESTED], {
      hints: [{ type: "entry-empty", identifier: "src/nope.ts" }],
    });
    const ran = prune(hinted);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain("entry-empty  src/nope.ts");
    expect(repository.read(BASELINE)).toBe(HELD);
    expect(prune(hinted, ["--json"]).code).toBe(2);
  });

  test.each(untrusted("default.json"))("$label: 2", ({ args, input, terminal, files, says }) => {
    project(HELD);
    repository.write({ "default.json": REPORT, ...files });
    const ran = runHoldline(["knip", "prune", ...args, "--base", "HEAD"], {
      cwd: repository.dir,
      input,
      terminal,
    });
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr.startsWith(`✗ ${says}`)).toBe(true);
    expect(ran.stderr).toContain(REPORTER);
    expect(ran.stderr).not.toContain("unusedB");
    expect(repository.read(BASELINE)).toBe(HELD);
  });

  test("the production run's report alone, which gives no hint, on a stale entry: 2", () => {
    project(HELD);
    const production = reportText([KEPT, TESTED], { hintsGiven: false });
    const ran = prune(production);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain("✗ no report given had Knip's configuration hints");
    expect(ran.stderr).toContain(
      "`holdline knip prune --report reports/knip-default.json --report -`",
    );
    expect(answerOf(prune(production, ["--json"]).stdout).refused?.reason).toBe("hints-unseen");
    expect(repository.read(BASELINE)).toBe(HELD);
  });

  test("a report that does not report devDependencies, against a devDependencies entry: 2", () => {
    const dev = "package.json devDependencies vitest";
    project(baselineOf([[dev]]));
    const production = reportText([], { reported: ["exports", "files"] });
    const ran = prune(production);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain("no report given reports devDependencies");
    expect(prune(production, ["--json"]).code).toBe(2);
    expect(repository.read(BASELINE)).toBe(baselineOf([[dev]]));
  });

  test.each([
    { args: ["--base", "HEAD"], names: "no knip-baseline.json committed at `HEAD`" },
    { args: ["--base", "no-such-ref"], names: "`no-such-ref` names no commit" },
  ])("with no baseline to start from: $names", ({ args, names }) => {
    project(null);
    const ran = prune(REPORT, args);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain(names);
    expect(ran.stderr).toContain("`holdline knip init`");
    expect(prune(REPORT, [...args, "--json"]).code).toBe(2);
  });

  test("with no baseline at HEAD to cap the base's, the base holding one", () => {
    project(HELD);
    git(repository.dir, ["switch", "--quiet", "--create", "work"]);
    rmSync(path.join(repository.dir, BASELINE));
    repository.commit();
    const ran = prune(REPORT, ["--base", "main"]);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain("no knip-baseline.json committed at `HEAD`");
    expect(ran.stderr).toContain("`holdline knip init`");
    expect(ran.stderr).toContain("then prune from `main`");
  });

  test.each([
    {
      baseline: HELD.replace("holdline@0.1.0", "holdline@0.5.0"),
      names: ["newer-release", "pgrade holdline"],
    },
    { baseline: "{oops", names: ["cannot be read"] },
    { baseline: baselineOf([[KEPT], [KEPT, "again"]]), names: ["src/b.ts exports unusedB"] },
  ])("a baseline committed at HEAD it cannot read, naming $names", ({ baseline, names }) => {
    project(baseline);
    const ran = prune();
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    for (const name of names) {
      expect(ran.stderr).toContain(name);
    }
    expect(prune(REPORT, ["--json"]).code).toBe(2);
    expect(repository.read(BASELINE)).toBe(baseline);
  });

  test("--report - given twice: 64, before any report is read", () => {
    project(HELD);
    const ran = prune(REPORT, ["--report", "-", "--report", "-"]);
    expect(ran.code).toBe(64);
    expect(ran.stdout).toBe("");
    expect(repository.read(BASELINE)).toBe(HELD);
  });
});

describe("holdline knip prune --help", () => {
  test("shows --base, with no default, and --report", () => {
    const ran = runHoldline(["knip", "prune", "--help"], { cwd: repository.dir, input: "" });
    const shown = `${ran.stdout}${ran.stderr}`.replaceAll(/\s+/gu, " ");
    expect(shown).toContain("--base <ref>");
    expect(shown).not.toContain('(default: "HEAD")');
    expect(shown).toContain("--report <file>");
  });
});
