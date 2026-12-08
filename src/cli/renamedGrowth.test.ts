// `holdline oxlint check` and `holdline knip check` with `--base` on a file git renamed since the
// base, run as a project runs them: in a fixture repository whose `origin/main` is a commit the tests
// make, the file moved with `git mv`, its entries moved with it or not.
import { renameSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import {
  fixtureRepository,
  git,
  hashOf,
  pointOriginMainAt,
} from "../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import { answerOf as knipAnswerOf, finding, reportText } from "./testing/knipReports.js";
import { answerOf as oxlintAnswerOf, diagnostic, reportOf } from "./testing/oxlintReports.js";
import { runHoldline } from "./testing/runHoldline.js";
import type { Ran } from "./testing/runHoldline.js";

const OXLINT = "oxlint-baseline.json";
const KNIP = "knip-baseline.json";
const ORIGIN = ["--base", "origin/main"];
const FROM = "src/core/read.ts";
const TO = "src/core/load.ts";
const RULE = "no-await-in-loop";

/** Enough text for git to take the moved file for the same one. */
const SOURCE = [
  ...Array.from({ length: 12 }, (_, line) => `export const line${String(line)} = 1;`),
  "",
].join("\n");

const oxlintBaseline = (file: string, count: number, reason = "debt"): string =>
  holdline.write("oxlint-baseline", {
    entries: [{ file, rule: RULE, kind: "diagnostic", count, reason }],
  });

const knipBaseline = (file: string, reason = "debt"): string =>
  holdline.write("knip-baseline", {
    entries: [{ ...finding(`${file} files ${file}`), reason }],
  });

/** Oxlint's report of `file` with `count` diagnostics of the rule. */
const oxlintReport = (file: string, count: number): string =>
  reportOf(
    1,
    Array.from({ length: count }, () => diagnostic(file, `eslint(${RULE})`, "error")),
  );

let repository: FixtureRepository;

beforeEach(() => {
  repository = fixtureRepository();
  repository.write({
    [FROM]: SOURCE,
    [OXLINT]: oxlintBaseline(FROM, 2),
    [KNIP]: knipBaseline(FROM),
  });
  repository.commit();
  pointOriginMainAt(repository.dir);
});

afterEach(() => {
  repository.remove();
});

const oxlint = (input: string, args: readonly string[] = ORIGIN): Ran =>
  runHoldline(["oxlint", "check", ...args], { cwd: repository.dir, input });

const knip = (args: readonly string[] = ORIGIN): Ran =>
  runHoldline(["knip", "check", ...args], {
    cwd: repository.dir,
    input: reportText([`${TO} files ${TO}`]),
  });

/** The first 7 characters of the commit `origin/main` names. */
const shortOf = (): string => hashOf(repository.dir, "origin/main").slice(0, 7);

/** Moves the file with `git mv`, its entries unchanged but for the path. */
function moveWithEntries(): void {
  git(repository.dir, ["mv", FROM, TO]);
  repository.write({ [OXLINT]: oxlintBaseline(TO, 2), [KNIP]: knipBaseline(TO) });
}

describe("a file git renamed since the base", () => {
  test("keeps its entries: moved unchanged, neither check lists growth", () => {
    moveWithEntries();
    expect(oxlint(oxlintReport(TO, 2))).toStrictEqual({
      code: 0,
      stdout: `✓ oxlint: nothing past the baseline (1 entry, 1 debt), nothing grown since origin/main (${shortOf()})\n`,
      stderr: "",
    });
    expect(knip()).toStrictEqual({
      code: 0,
      stdout: `✓ knip: nothing past the baseline (1 entry, 1 debt), nothing grown since origin/main (${shortOf()})\n`,
      stderr: "",
    });
  });

  test("names the old path on a raised count", () => {
    moveWithEntries();
    repository.write({ [OXLINT]: oxlintBaseline(TO, 3) });
    const input = oxlintReport(TO, 3);
    expect(oxlint(input)).toStrictEqual({
      code: 1,
      stdout: [
        `✗ grown since origin/main (${shortOf()}) — only the maintainer raises the baseline`,
        `  ${TO}  ${RULE}  diagnostic  2 → 3, renamed from ${FROM}`,
        "",
      ].join("\n"),
      stderr: "",
    });
    expect(oxlintAnswerOf(oxlint(input, [...ORIGIN, "--json"]).stdout).grown).toStrictEqual([
      {
        file: TO,
        rule: RULE,
        kind: "diagnostic",
        growth: "higher-count",
        base: 2,
        count: 3,
        renamedFrom: FROM,
      },
    ]);
  });

  test("names the old path on relabelled debt, in the Knip text and answer", () => {
    moveWithEntries();
    repository.write({ [KNIP]: knipBaseline(TO, "kept on purpose") });
    expect(knip()).toStrictEqual({
      code: 1,
      stdout: [
        `✗ grown since origin/main (${shortOf()}) — only the maintainer raises the baseline`,
        `  ${TO}  files  ${TO}  debt → exception, renamed from ${FROM}`,
        "",
      ].join("\n"),
      stderr: "",
    });
    expect(knipAnswerOf(knip([...ORIGIN, "--json"]).stdout).grown).toStrictEqual([
      {
        file: TO,
        type: "files",
        name: TO,
        growth: "debt-relabelled",
        renamedFrom: FROM,
      },
    ]);
  });

  test("a move git has not been told of is not followed: its entries fail as new", () => {
    renameSync(path.join(repository.dir, FROM), path.join(repository.dir, TO));
    repository.write({ [OXLINT]: oxlintBaseline(TO, 2), [KNIP]: knipBaseline(TO) });
    const ran = oxlint(oxlintReport(TO, 2));
    expect(ran.code).toBe(1);
    expect(ran.stdout).toContain(`  ${TO}  ${RULE}  diagnostic  0 → 2, new\n`);
    expect(ran.stdout).not.toContain("renamed from");
    expect(knip().stdout).toContain(`  ${TO}  files  ${TO}  new\n`);
  });

  test("a rename git lists once staged is followed", () => {
    renameSync(path.join(repository.dir, FROM), path.join(repository.dir, TO));
    repository.write({ [OXLINT]: oxlintBaseline(TO, 2), [KNIP]: knipBaseline(TO) });
    git(repository.dir, ["add", "--all"]);
    expect(oxlint(oxlintReport(TO, 2)).code).toBe(0);
    expect(knip().code).toBe(0);
  });

  test("an entry left under the old path of a renamed file fails as new there", () => {
    git(repository.dir, ["mv", FROM, TO]);
    repository.write({ [OXLINT]: oxlintBaseline(FROM, 2) });
    const ran = oxlint(oxlintReport(TO, 2));
    expect(ran.stdout).toContain(`  ${FROM}  ${RULE}  diagnostic  0 → 2, new\n`);
  });
});
