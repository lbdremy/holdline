// Reading the base writes nothing: a `check --base origin/main` that passes, one that fails on
// growth and ones refused for an unreadable base each leave the baseline's bytes, `git status`, the
// refs and `.git/FETCH_HEAD` as they were. The repositories have a real bare remote, fetched once
// before the runs.
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { addRemote, fixtureRepository, git } from "../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import { finding, reportText } from "./testing/knipReports.js";
import { diagnostic, reportOf } from "./testing/oxlintReports.js";
import { runHoldline } from "./testing/runHoldline.js";
import type { Ran } from "./testing/runHoldline.js";
import {
  baselineOf as tsconfigBaselineOf,
  entry as tsconfigEntry,
  projectWith,
  resolvedOf,
  STRICTEST,
} from "./testing/tsconfigProject.js";

const ORIGIN = ["--base", "origin/main"];

/** A project whose `origin/main` is a fetched commit: its repository, its baseline file, what a
 *  `check` of its tool runs on it, and how to make its working baseline grow past the base's. */
interface Scenario {
  readonly repository: FixtureRepository;
  readonly baseline: string;
  readonly check: (args: readonly string[]) => Ran;
  readonly grow: () => void;
}

const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) {
    cleanup();
  }
});

/** Commits the project, gives it a fetched remote, and leaves a branch `broken` whose commit holds
 *  an unreadable baseline, the working tree back at the commit `origin/main` names. */
function withRemote(repository: FixtureRepository, baseline: string): void {
  repository.commit();
  const text = repository.read(baseline);
  const remote = addRemote(repository.dir);
  cleanups.push(repository.remove, () => {
    rmSync(remote, { recursive: true, force: true });
  });
  repository.write({ [baseline]: "{oops" });
  repository.commit("broken");
  git(repository.dir, ["branch", "broken"]);
  git(repository.dir, ["reset", "--hard", "--quiet", "origin/main"]);
  expect(repository.read(baseline)).toBe(text);
}

function oxlintScenario(): Scenario {
  const BASELINE = "oxlint-baseline.json";
  const repository = fixtureRepository();
  const baselineOf = (count: number): string =>
    holdline.write("oxlint-baseline", {
      entries: [
        { file: "src/a.ts", rule: "no-console", kind: "diagnostic", count, reason: "debt" },
      ],
    });
  repository.write({ "src/a.ts": "export {};\n", [BASELINE]: baselineOf(1) });
  withRemote(repository, BASELINE);
  let count = 1;
  return {
    repository,
    baseline: BASELINE,
    grow: (): void => {
      count = 2;
      repository.write({ [BASELINE]: baselineOf(count) });
    },
    check: (args): Ran =>
      runHoldline(["oxlint", "check", ...args], {
        cwd: repository.dir,
        input: reportOf(
          1,
          Array.from({ length: count }, () =>
            diagnostic("src/a.ts", "eslint(no-console)", "error"),
          ),
        ),
      }),
  };
}

function knipScenario(): Scenario {
  const BASELINE = "knip-baseline.json";
  const repository = fixtureRepository();
  const places = ["src/a.ts exports a", "src/a.ts exports b"];
  const baselineOf = (accepted: readonly string[]): string =>
    holdline.write("knip-baseline", {
      entries: accepted.map((place) => ({ ...finding(place), reason: "debt" })),
    });
  repository.write({ "README.md": "# project\n", [BASELINE]: baselineOf(places.slice(0, 1)) });
  withRemote(repository, BASELINE);
  let now = places.slice(0, 1);
  return {
    repository,
    baseline: BASELINE,
    grow: (): void => {
      now = places;
      repository.write({ [BASELINE]: baselineOf(now) });
    },
    check: (args): Ran =>
      runHoldline(["knip", "check", ...args], { cwd: repository.dir, input: reportText(now) }),
  };
}

function tsconfigScenario(): Scenario {
  const BASELINE = "tsconfig-baseline.json";
  const loose = { ...STRICTEST, skipLibCheck: true };
  const project = projectWith(loose, {
    baseline: tsconfigBaselineOf(["tsconfig.json"], [tsconfigEntry("skipLibCheck")]),
  });
  withRemote(project, BASELINE);
  return {
    repository: project,
    baseline: BASELINE,
    grow: (): void => {
      project.write({
        [BASELINE]: tsconfigBaselineOf(["tsconfig.json"], [tsconfigEntry("skipLibCheck", "kept")]),
      });
    },
    check: (args): Ran => project.holdline(["check", ...args], resolvedOf(loose)),
  };
}

/** What a run must leave as it found it: the baseline's bytes, `git status`, the refs and the
 *  record of the last fetch. */
function held({ repository, baseline }: Scenario): readonly string[] {
  const { dir } = repository;
  return [
    repository.read(baseline),
    git(dir, ["status", "--porcelain"]),
    git(dir, ["for-each-ref"]),
    readFileSync(path.join(dir, ".git/FETCH_HEAD"), "utf8"),
  ];
}

describe.each([
  { tool: "oxlint", scenario: oxlintScenario },
  { tool: "knip", scenario: knipScenario },
  { tool: "tsconfig", scenario: tsconfigScenario },
])("holdline $tool check --base", ({ scenario }) => {
  test("that passes leaves the baseline, the status, the refs and FETCH_HEAD as they were", () => {
    const project = scenario();
    const before = held(project);
    expect(project.check(ORIGIN).code).toBe(0);
    expect(held(project)).toStrictEqual(before);
  });

  test("that fails on growth leaves them as they were", () => {
    const project = scenario();
    project.grow();
    const before = held(project);
    expect(project.check(ORIGIN).code).toBe(1);
    expect(held(project)).toStrictEqual(before);
  });

  test.each(["broken", "no-such-ref"])(
    "refused for the base %s leaves them as they were",
    (ref) => {
      const project = scenario();
      const before = held(project);
      const ran = project.check(["--base", ref]);
      expect(ran.code).toBe(2);
      expect(ran.stdout).toBe("");
      expect(held(project)).toStrictEqual(before);
    },
  );
});
