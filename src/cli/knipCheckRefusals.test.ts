// `holdline knip check` refusing, run as a project runs it: in a fixture repository, a report it
// cannot trust or that leaves an entry's issue type unreported, a missing or unreadable baseline,
// and `--report -` given twice; each exits 2 (64 for the call), prints nothing on stdout and leaves
// the baseline's bytes.
import { rmSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { fixtureRepository } from "../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../adapters/testing/fixtureRepository.js";
import { BASELINE, BOTH, DEFAULT, PRODUCTION, THREE } from "./testing/knipCheckProject.js";
import { answerOf, finding, reportText } from "./testing/knipReports.js";
import { REPORTER, untrusted } from "./testing/knipUntrusted.js";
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
      "knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter --output-file reports/knip-default.json",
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
        $schema: `https://unpkg.com/@lbdremy/holdline@${version}/json/knip-baseline.schema.json`,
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
