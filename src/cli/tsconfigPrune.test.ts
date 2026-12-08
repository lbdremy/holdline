// `holdline tsconfig prune` run as a project runs it: in a fixture repository with committed
// baselines, a resolved configuration on stdin, its exit code, stdout, stderr and the baseline's
// bytes the real ones. The tsc outputs piped are written by hand here, as tsc 7.0.2 prints them;
// tsconfigRealTsc.test.ts pipes the real one, and tsconfigPruneRefusals.test.ts holds the refusals.
import { afterEach, describe, expect, test } from "vitest";
import { git } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import {
  answerOf,
  baselineOf,
  entry,
  nothingGrownSinceHead,
  resolvedOf,
  STRICTEST,
} from "./testing/tsconfigProject.js";
import type { TsconfigProject } from "./testing/tsconfigProject.js";
import { committedProject, HEAD, OPTIONS } from "./testing/tsconfigPruneProject.js";

const BASELINE = "tsconfig-baseline.json";

const projects: TsconfigProject[] = [];

afterEach(() => {
  for (const project of projects.splice(0)) {
    project.remove();
  }
});

/** `committedProject`'s project, removed after the test. */
function committed(
  options: Readonly<Record<string, boolean>>,
  baseline?: string | null,
): TsconfigProject {
  const project = committedProject(options, baseline);
  projects.push(project);
  return project;
}

/** The entries of the baseline `project` holds now, as `[config, option, reason]`. */
function entriesOf(project: TsconfigProject): readonly (readonly string[])[] {
  const read = holdline.parse["tsconfig-baseline"](project.read(BASELINE));
  if (!read.ok) {
    throw new Error("the baseline cannot be read");
  }
  return read.value.entries.map(({ config, option, reason }) => [config, option, reason]);
}

describe("holdline tsconfig prune on the spec's two configurations", () => {
  test("drops skipLibCheck of tsconfig.json, keeps the others with their reasons, then check names erasableSyntaxOnly only", () => {
    const project = committed(OPTIONS);
    expect(project.holdline(["prune", ...HEAD], resolvedOf(OPTIONS))).toStrictEqual({
      code: 0,
      stdout: [
        "✓ pruned tsconfig-baseline.json from HEAD: tsconfig.json, 1 dropped",
        "  tsconfig.json  skipLibCheck",
        "",
      ].join("\n"),
      stderr: "",
    });
    expect(entriesOf(project)).toStrictEqual([
      ["tsconfig.json", "isolatedDeclarations", "Declarations are inferred."],
      ["tsconfig.test.json", "skipLibCheck", "The tests import untyped code."],
    ]);
    expect(holdline.parse["tsconfig-baseline"](project.read(BASELINE))).toMatchObject({
      ok: true,
      value: { configs: ["tsconfig.json", "tsconfig.test.json"] },
    });
    // The pruned file, not committed, checked against the commit it was pruned from.
    expect(project.holdline(["check", ...HEAD], resolvedOf(OPTIONS))).toStrictEqual({
      code: 1,
      stdout: `✗ looser than the strictest for TypeScript 7.0.2\n  tsconfig.json  erasableSyntaxOnly  false  strictest: true\n${nothingGrownSinceHead(project)}\n`,
      stderr: "",
    });
  });

  test("writes the configurations ordered when the committed baseline lists them out of order", () => {
    const unordered = baselineOf(
      ["tsconfig.test.json", "tsconfig.json"],
      [entry("skipLibCheck", "A dependency's types fail.")],
    );
    const project = committed(OPTIONS, unordered);
    expect(project.holdline(["prune", ...HEAD], resolvedOf(OPTIONS))).toMatchObject({
      code: 0,
      stderr: "",
    });
    expect(holdline.parse["tsconfig-baseline"](project.read(BASELINE))).toMatchObject({
      ok: true,
      value: { configs: ["tsconfig.json", "tsconfig.test.json"], entries: [] },
    });
  });

  test("answers --json with what it dropped, as a tsconfig-answer", () => {
    const project = committed(OPTIONS);
    const ran = project.holdline(["prune", ...HEAD, "--json"], resolvedOf(OPTIONS));
    expect(ran).toMatchObject({ code: 0, stderr: "" });
    expect(answerOf(ran.stdout)).toMatchObject({
      tool: "tsconfig",
      command: "prune",
      ok: true,
      config: "tsconfig.json",
      baseline: { entries: 2, debt: 0 },
      pruned: {
        base: "HEAD",
        dropped: [{ option: "skipLibCheck", reason: "A dependency's types fail." }],
      },
    });
  });

  test("drops nothing, and still exits 0, when every entry is needed", () => {
    const project = committed({ ...OPTIONS, skipLibCheck: true });
    const before = entriesOf(project);
    const ran = project.holdline(
      ["prune", ...HEAD],
      resolvedOf({ ...OPTIONS, skipLibCheck: true }),
    );
    expect(ran).toMatchObject({
      code: 0,
      stdout: "✓ pruned tsconfig-baseline.json from HEAD: tsconfig.json, 0 dropped\n",
    });
    // The file is written ordered by configuration then option; the entries are the same.
    const flat = (rows: readonly (readonly string[])[]): ReadonlySet<string> =>
      new Set(rows.map((row) => row.join(" | ")));
    expect(flat(entriesOf(project))).toStrictEqual(flat(before));
  });
});

describe("holdline tsconfig prune reads the committed baselines, never the working copy", () => {
  const ACCEPTED = { ...STRICTEST, noUnusedLocals: false, noUnusedParameters: false };
  const LOOSE = { ...ACCEPTED, allowUnusedLabels: true };

  test("erases an entry added by hand and never committed", () => {
    const project = committed(
      ACCEPTED,
      baselineOf(["tsconfig.json"], [entry("noUnusedLocals", "Locals.")]),
    );
    project.write({
      [BASELINE]: baselineOf(
        ["tsconfig.json"],
        [entry("noUnusedLocals", "Locals."), entry("noUnusedParameters", "Added by hand.")],
      ),
    });
    expect(project.holdline(["prune", ...HEAD], resolvedOf(ACCEPTED)).code).toBe(0);
    expect(entriesOf(project)).toStrictEqual([["tsconfig.json", "noUnusedLocals", "Locals."]]);
  });

  test("--base main writes HEAD's entries without the one main lacks and none HEAD lacks", () => {
    const project = committed(
      LOOSE,
      baselineOf(
        ["tsconfig.json"],
        [entry("allowUnusedLabels", "Only main."), entry("noUnusedLocals", "main reason")],
      ),
    );
    git(project.dir, ["checkout", "--quiet", "-b", "work"]);
    project.write({
      [BASELINE]: baselineOf(
        ["tsconfig.json"],
        [entry("noUnusedLocals", "head reason"), entry("noUnusedParameters", "Only HEAD.")],
      ),
    });
    project.commit("work");
    const ran = project.holdline(["prune", "--base", "main"], resolvedOf(LOOSE));
    expect(ran).toMatchObject({
      code: 0,
      stdout:
        "✓ pruned tsconfig-baseline.json from main: tsconfig.json, 1 dropped\n  tsconfig.json  allowUnusedLabels\n",
    });
    expect(entriesOf(project)).toStrictEqual([["tsconfig.json", "noUnusedLocals", "main reason"]]);
  });
});
