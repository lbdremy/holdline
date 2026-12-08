// `holdline knip check --base` on a baseline that grew since the base, run as a project runs it: in
// a fixture repository whose `origin/main` is a commit the tests make, the report on stdin matching
// the working baseline, so that growth is the only thing that can fail.
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import {
  fixtureRepository,
  hashOf,
  pointOriginMainAt,
} from "../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import { answerOf, finding, reportText } from "./testing/knipReports.js";
import { runHoldline } from "./testing/runHoldline.js";
import type { Ran } from "./testing/runHoldline.js";

const BASELINE = "knip-baseline.json";
const ORIGIN = ["--base", "origin/main"];
const HEADING = "— only the maintainer raises the baseline";

/** An entry as `file type name`, with the reason `debt` unless told. */
type Held = readonly [place: string, reason?: string];

const baselineOf = (entries: readonly Held[]): string =>
  holdline.write("knip-baseline", {
    entries: entries.map(([place, reason = "debt"]) => Object.assign(finding(place), { reason })),
  });

const PARSE = "src/legacy.ts exports parseLegacy";
const RUN = "src/legacy.ts exports runLegacy";

let repository: FixtureRepository;

beforeEach(() => {
  repository = fixtureRepository();
});

afterEach(() => {
  repository.remove();
});

/** Commits the base baseline (none when `null`) and points `origin/main` there, writes the working
 *  baseline over it, and gives the report that finds exactly what the working baseline holds. */
function setup(
  base: readonly Held[] | null,
  working: readonly Held[],
  extra: Parameters<typeof reportText>[1] = {},
): string {
  repository.write({ "README.md": "# project\n" });
  if (base !== null) {
    repository.write({ [BASELINE]: baselineOf(base) });
  }
  repository.commit();
  pointOriginMainAt(repository.dir);
  repository.write({ [BASELINE]: baselineOf(working) });
  return reportText(
    working.map(([place]) => place),
    extra,
  );
}

const check = (input: string, args: readonly string[] = ORIGIN): Ran =>
  runHoldline(["knip", "check", ...args], { cwd: repository.dir, input });

/** The first 7 characters of the commit `ref` names. */
const shortOf = (ref: string): string => hashOf(repository.dir, ref).slice(0, 7);

describe("holdline knip check fails on growth since the base", () => {
  test("lists relabelled debt and a new entry under a heading naming the base", () => {
    const input = setup(
      [[PARSE], ["src/a.ts exports a"]],
      [[PARSE, "kept on purpose"], [RUN], ["src/a.ts exports a"]],
    );
    expect(check(input)).toStrictEqual({
      code: 1,
      stdout: [
        `✗ grown since origin/main (${shortOf("origin/main")}) ${HEADING}`,
        "  src/legacy.ts  exports  parseLegacy  debt → exception",
        "  src/legacy.ts  exports  runLegacy    new",
        "",
      ].join("\n"),
      stderr: "",
    });
  });

  test("passes when the working copy only lowers the base's baseline, and says nothing grew", () => {
    const input = setup(
      [[PARSE], [RUN], ["src/a.ts exports a", "kept"], ["src/b.ts exports b"]],
      [[PARSE], ["src/a.ts exports a"]],
    );
    expect(check(input)).toStrictEqual({
      code: 0,
      stdout: `✓ knip: nothing past the baseline (2 entries, 2 debt), nothing grown since origin/main (${shortOf("origin/main")})\n`,
      stderr: "",
    });
  });

  test("names the base on its last line when it fails and nothing grew", () => {
    setup([[PARSE]], [[PARSE]]);
    const found = reportText([PARSE, "src/new.ts exports fresh"]);
    expect(check(found)).toStrictEqual({
      code: 1,
      stdout: [
        "✗ past the baseline",
        "  src/new.ts  exports  fresh",
        `✓ nothing grown since origin/main (${shortOf("origin/main")})`,
        "",
      ].join("\n"),
      stderr: "",
    });
  });

  test("passes when a reason becomes debt", () => {
    const input = setup([[PARSE, "kept"]], [[PARSE]]);
    expect(check(input).code).toBe(0);
  });

  test("makes both debt entries new when the base holds no baseline", () => {
    const input = setup(null, [[PARSE], [RUN]]);
    expect(check(input)).toStrictEqual({
      code: 1,
      stdout: [
        `✗ grown since origin/main (${shortOf("origin/main")}) ${HEADING}`,
        "  src/legacy.ts  exports  parseLegacy  new",
        "  src/legacy.ts  exports  runLegacy    new",
        "",
      ].join("\n"),
      stderr: "",
    });
  });
});

describe("holdline knip check --json", () => {
  interface Project {
    readonly outcome: string;
    readonly code: number;
    readonly ok: boolean;
    readonly working: readonly Held[];
    readonly grown: readonly object[];
  }
  const projects: readonly Project[] = [
    {
      outcome: "growth",
      code: 1,
      ok: false,
      working: [[PARSE], [RUN]],
      grown: [{ file: "src/legacy.ts", type: "exports", name: "runLegacy", growth: "new-entry" }],
    },
    { outcome: "a pass", code: 0, ok: true, working: [[PARSE]], grown: [] },
  ];

  test.each(projects)(
    "answers $outcome with the base, grown and the same exit",
    ({ code, ok, working, grown }) => {
      const input = setup([[PARSE]], working);
      const json = check(input, [...ORIGIN, "--json"]);
      expect([json.code, check(input).code]).toStrictEqual([code, code]);
      expect(holdline.parseDocument(json.stdout)).toMatchObject({
        ok: true,
        format: "knip-answer",
        stamp: "0.1.0",
      });
      expect(answerOf(json.stdout)).toMatchObject({
        ok,
        base: { ref: "origin/main", commit: hashOf(repository.dir, "origin/main") },
        grown,
      });
    },
  );

  test("one answer lists a finding past the baseline, a configuration hint and a grown entry", () => {
    setup([[PARSE]], [[PARSE], [RUN]]);
    const found = reportText([PARSE, RUN, "src/new.ts exports fresh"], {
      hints: [{ type: "entry-empty", identifier: "src/nope.ts" }],
    });
    const ran = check(found, [...ORIGIN, "--json"]);
    expect(ran.code).toBe(1);
    const answer = answerOf(ran.stdout);
    expect([
      answer.past.map(({ name }) => name),
      answer.hints.map(({ identifier }) => identifier),
      answer.grown?.map(({ name, growth }) => `${name} ${growth}`),
    ]).toStrictEqual([["fresh"], ["src/nope.ts"], ["runLegacy new-entry"]]);
    const text = check(found).stdout;
    for (const heading of ["✗ past the baseline", "✗ a configuration hint", "✗ grown since"]) {
      expect(text).toContain(heading);
    }
  });
});
