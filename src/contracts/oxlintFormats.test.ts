// The three formats the Oxlint commands bring: a baseline written and read back, the formats the
// door lists, and Oxlint's report as each recorded release writes it, or with a field moved.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { holdline } from "./holdline.js";

const REPORTS = path.join(import.meta.dirname, "testing/oxlintReports");

/** A release as its numbers, to sort releases. */
const numbersOf = (release: string): readonly number[] => release.split(".").map(Number);

/** Which of two releases comes first. */
function byRelease(a: string, b: string): number {
  const [left, right] = [numbersOf(a), numbersOf(b)];
  const differs = left.findIndex((part, index) => part !== right[index]);
  return differs === -1 ? 0 : (left[differs] ?? 0) - (right[differs] ?? 0);
}

/** The releases whose report is recorded. */
const recorded: readonly string[] = readdirSync(REPORTS)
  .filter((file) => file.endsWith(".json"))
  .map((file) => file.slice(0, -".json".length));

const reportOf = (release: string): string =>
  readFileSync(path.join(REPORTS, `${release}.json`), "utf8");

/** The release of `releases` that `before` puts first. */
function firstOf(releases: readonly string[], before: (a: string, b: string) => boolean): string {
  let found = "";
  for (const release of releases) {
    if (found === "" || before(release, found)) {
      found = release;
    }
  }
  return found;
}

const lowest = firstOf(recorded, (a, b) => byRelease(a, b) < 0);
const latest = firstOf(recorded, (a, b) => byRelease(a, b) > 0);

describe("oxlint-baseline", () => {
  test("is read back by parseDocument as written, at stamp 0.1.0", () => {
    const value = {
      entries: [
        { file: "src/a.ts", rule: "no-console", kind: "line" as const, count: 2, reason: "debt" },
      ],
    };
    const text = holdline.write("oxlint-baseline", value);
    expect(text).toMatch(
      /^\{\n {2}"\$schema": "https:\/\/unpkg\.com\/@lbdremy\/holdline@0\.1\.0\/json\//u,
    );
    expect(holdline.parseDocument(text)).toStrictEqual({
      ok: true,
      format: "oxlint-baseline",
      stamp: "0.1.0",
      upgradedFrom: null,
      value,
    });
  });

  test("refuses a count below 1, naming its path", () => {
    const text = JSON.stringify({
      $schema: holdline.parse["oxlint-baseline"].url,
      entries: [{ file: "a.ts", rule: "r", kind: "line", count: 0, reason: "debt" }],
    });
    expect(holdline.parseDocument(text)).toMatchObject({
      ok: false,
      failure: { kind: "invalid", path: "entries[0].count" },
    });
  });
});

describe("check-answer", () => {
  const COUNTED = { file: "src/a.ts", rule: "no-console", kind: "line", baseline: 0, found: 2 };
  const BODY = {
    tool: "oxlint",
    command: "raise",
    ok: true,
    past: [],
    stale: [],
    unreasoned: [],
    ruleless: [],
  };
  const RAISED = {
    from: { ref: "HEAD", commit: "a".repeat(40) },
    reason: "debt",
    added: [{ ...COUNTED, reason: "debt" }],
    raised: [{ ...COUNTED, baseline: 1 }],
    gone: [{ ...COUNTED, baseline: 1, found: 0 }],
  };
  const read = (body: object, url = holdline.parse["check-answer"].url): unknown =>
    holdline.parse["check-answer"](JSON.stringify({ $schema: url, ...body }));

  test.each([
    ["a raise with what it raised", { ...BODY, raised: RAISED }],
    [
      "a raise refused for a modified baseline",
      { ...BODY, ok: false, refused: { reason: "baseline-modified", message: "Modified." } },
    ],
  ])("reads %s, at stamp 0.2.0", (_case, body) => {
    expect(read(body)).toMatchObject({ ok: true, stamp: "0.2.0", value: body });
  });

  test("refuses a key `raised` does not name, naming its path", () => {
    expect(read({ ...BODY, raised: { ...RAISED, written: true } })).toMatchObject({
      ok: false,
      failure: { kind: "invalid", path: "raised.written" },
    });
  });

  test("reads a 0.1.0 prune answer, upgraded to the same value", () => {
    const body = {
      ...BODY,
      command: "prune",
      pruned: { base: "origin/main", lowered: [], dropped: [COUNTED] },
    };
    const url = holdline.parse["check-answer"].url.replace("@0.2.0", "@0.1.0");
    expect(read(body, url)).toStrictEqual({
      ok: true,
      format: "check-answer",
      stamp: "0.2.0",
      upgradedFrom: "0.1.0",
      value: body,
    });
  });
});

describe("the formats the door lists", () => {
  test("are the seven written formats, the answers at 0.2.0, and the two read ones", () => {
    expect(holdline.formats).toStrictEqual([
      expect.objectContaining({ kind: "written", name: "oxlint-baseline", stamp: "0.1.0" }),
      expect.objectContaining({ kind: "written", name: "check-answer", stamp: "0.2.0" }),
      expect.objectContaining({ kind: "written", name: "tsconfig-baseline", stamp: "0.1.0" }),
      expect.objectContaining({ kind: "written", name: "tsconfig-answer", stamp: "0.2.0" }),
      expect.objectContaining({ kind: "written", name: "knip-report", stamp: "0.1.0" }),
      expect.objectContaining({ kind: "written", name: "knip-baseline", stamp: "0.1.0" }),
      expect.objectContaining({ kind: "written", name: "knip-answer", stamp: "0.2.0" }),
      expect.objectContaining({ kind: "read", name: "oxlint-report" }),
      expect.objectContaining({ kind: "read", name: "tsconfig-resolved", accepts: "tsc 7.0.2" }),
    ]);
  });
});

describe("oxlint-report", () => {
  test("has a report recorded for more than one release", () => {
    expect(recorded.length).toBeGreaterThan(1);
  });

  test.each(recorded)("reads the report Oxlint %s writes", (release) => {
    expect(holdline.parse["oxlint-report"](reportOf(release))).toMatchObject({
      ok: true,
      format: "oxlint-report",
      value: {
        diagnostics: [
          { filename: "a.ts", code: "eslint(no-debugger)" },
          { filename: "b.ts", code: "eslint(use-isnan)" },
        ],
        number_of_files: 2,
      },
    });
  });

  test("names the lowest and the highest release recorded as the ones it accepts", () => {
    expect(holdline.parse["oxlint-report"].accepts).toBe(`Oxlint ${lowest} to ${latest}`);
  });

  test.each([
    {
      moved: "number_of_files renamed files_count",
      from: '"number_of_files"',
      to: '"files_count"',
      path: "number_of_files",
    },
    {
      moved: "a first diagnostic whose filename is a number",
      from: '"filename": "a.ts"',
      to: '"filename": 7',
      path: "diagnostics[0].filename",
    },
  ])("is invalid with $moved, naming $path", ({ from, to, path: at }) => {
    const moved = reportOf(latest).replace(from, to);
    expect(moved).not.toBe(reportOf(latest));
    expect(holdline.parse["oxlint-report"](moved)).toMatchObject({
      ok: false,
      failure: { kind: "invalid", path: at },
    });
  });
});
