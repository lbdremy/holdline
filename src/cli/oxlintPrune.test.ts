// `holdline oxlint prune` run as a project runs it: in a fixture repository with committed
// baselines, Oxlint's report on stdin, its exit code, stdout, stderr and the baseline's bytes the
// real ones.
import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { fixtureRepository, git } from "../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import { answerOf, diagnostic, reportOf } from "./testing/oxlintReports.js";
import { runHoldline } from "./testing/runHoldline.js";
import type { Ran } from "./testing/runHoldline.js";

const BASELINE = "oxlint-baseline.json";

type Entry = Parameters<typeof holdline.write<"oxlint-baseline">>[1]["entries"][number];

/** An entry of `src/a.ts`, of count 1 and reason `debt` unless `accepted` says otherwise. */
const entry = (rule: string, kind: Entry["kind"], accepted: Partial<Entry> = {}): Entry => ({
  file: "src/a.ts",
  rule,
  kind,
  count: 1,
  reason: "debt",
  ...accepted,
});

const baselineOf = (...entries: readonly Entry[]): string =>
  holdline.write("oxlint-baseline", { entries });

const SOURCE = "// oxlint-disable-next-line no-console -- logged on purpose\nconsole.log(1);\n";
const HELD = baselineOf(entry("no-console", "line"));
const STALE = baselineOf(entry("no-console", "line", { count: 2 }));
const CLEAN = reportOf(1);

let repository: FixtureRepository;

beforeEach(() => {
  repository = fixtureRepository();
});

afterEach(() => {
  repository.remove();
});

/** Writes and commits the project: `src/a.ts` and, unless `null`, the baseline. */
function project(baseline: string | null, source = SOURCE): void {
  repository.write({ "src/a.ts": source, ...(baseline === null ? {} : { [BASELINE]: baseline }) });
  repository.commit();
}

/** Runs `holdline oxlint <command> --base HEAD`, unless `args` name another base. */
const oxlint = (command: string, input: string, args: readonly string[] = []): Ran =>
  runHoldline(
    ["oxlint", command, ...(args.includes("--base") ? [] : ["--base", "HEAD"]), ...args],
    {
      cwd: repository.dir,
      input,
    },
  );

const prune = (input = CLEAN, args: readonly string[] = []): Ran => oxlint("prune", input, args);

const present = (): boolean => existsSync(path.join(repository.dir, BASELINE));

/** Leaves the working copy of the baseline holding `text`, or removes it when `null`. */
function workingCopy(text: string | null): void {
  if (text === null) {
    rmSync(path.join(repository.dir, BASELINE));
    return;
  }
  repository.write({ [BASELINE]: text });
}

describe("holdline oxlint prune lowers the base's baseline", () => {
  const written = entry("no-console", "line", { count: 3, reason: "A sentence saying why." });
  const gone = entry("no-debugger", "line", { count: 2 });

  test("lowers and drops, keeps reasons, and check then passes", () => {
    project(baselineOf(written, gone));
    expect(prune()).toStrictEqual({
      code: 0,
      stdout: [
        "✓ pruned oxlint-baseline.json from HEAD: 1 lowered, 1 dropped",
        "  src/a.ts  no-console   line  3 → 1",
        "  src/a.ts  no-debugger  line  2 → 0, dropped",
        "",
      ].join("\n"),
      stderr: "",
    });
    expect(repository.read(BASELINE)).toBe(baselineOf({ ...written, count: 1 }));
    expect(oxlint("check", CLEAN).code).toBe(0);
  });

  test("adds or raises nothing, and reports neither a past count nor a ruleless directive", () => {
    project(STALE, `${SOURCE}// eslint-disable-next-line\nalert(1);\n`);
    const past = diagnostic("src/a.ts", "eslint(no-debugger)", "error");
    const ran = prune(reportOf(1, [past]), ["--json"]);
    expect(ran.code).toBe(0);
    expect(holdline.parseDocument(ran.stdout)).toMatchObject({
      ok: true,
      format: "check-answer",
      stamp: "0.1.0",
    });
    expect(answerOf(ran.stdout)).toMatchObject({
      command: "prune",
      ok: true,
      past: [],
      stale: [],
      unreasoned: [],
      ruleless: [],
      pruned: { base: "HEAD", lowered: [{ baseline: 2, found: 1 }], dropped: [] },
    });
    expect(repository.read(BASELINE)).toBe(HELD);
  });

  test.each([
    {
      copy: "with a hand-added entry, a raised count and an edited $comment",
      text: baselineOf(
        entry("no-console", "line", { count: 5 }),
        entry("no-debugger", "diagnostic"),
      ).replace(/"\$comment": "[^"]*"/u, '"$comment": "edited"'),
    },
    { copy: "that is not JSON", text: "{oops" },
    { copy: "that does not exist", text: null },
  ])("overwrites a working copy $copy with HEAD's entries", ({ text }) => {
    project(HELD);
    workingCopy(text);
    expect(prune()).toStrictEqual({
      code: 0,
      stdout: "✓ pruned oxlint-baseline.json from HEAD: 0 lowered, 0 dropped\n",
      stderr: "",
    });
    expect(repository.read(BASELINE)).toBe(HELD);
  });

  test("starts from the commit --base names, capped by HEAD's", () => {
    const counted = (count: number): string =>
      baselineOf(entry("no-console", "line", { count, reason: "why" }));
    project(counted(3), SOURCE.repeat(3));
    git(repository.dir, ["switch", "--quiet", "--create", "work"]);
    repository.write({ [BASELINE]: counted(2) });
    repository.commit();

    expect(prune(CLEAN, ["--base", "main"])).toStrictEqual({
      code: 0,
      stdout: [
        "✓ pruned oxlint-baseline.json from main: 1 lowered, 0 dropped",
        "  src/a.ts  no-console  line  3 → 2",
        "",
      ].join("\n"),
      stderr: "",
    });
    expect(repository.read(BASELINE)).toBe(counted(2));

    expect(prune(CLEAN, ["--base", "HEAD"]).code).toBe(0);
    expect(repository.read(BASELINE)).toBe(counted(2));
  });

  test("keeps dropped an entry the base has and HEAD dropped, the code still having it", () => {
    const debugged = `${SOURCE}// oxlint-disable-next-line no-debugger\ndebugger;\n`;
    const stopped = entry("no-debugger", "line", { reason: "why" });
    project(baselineOf(entry("no-console", "line"), stopped), debugged);
    git(repository.dir, ["switch", "--quiet", "--create", "work"]);
    repository.write({ [BASELINE]: HELD });
    repository.commit();

    expect(prune(CLEAN, ["--base", "main"])).toStrictEqual({
      code: 0,
      stdout: [
        "✓ pruned oxlint-baseline.json from main: 0 lowered, 1 dropped",
        "  src/a.ts  no-debugger  line  1 → 0, dropped",
        "",
      ].join("\n"),
      stderr: "",
    });
    expect(repository.read(BASELINE)).toBe(HELD);
    expect(oxlint("check", CLEAN).code).toBe(1);
  });

  test("writes no entry the base does not have, HEAD having it", () => {
    project(HELD, `${SOURCE}// oxlint-disable-next-line no-debugger\ndebugger;\n`);
    git(repository.dir, ["switch", "--quiet", "--create", "work"]);
    repository.write({
      [BASELINE]: baselineOf(entry("no-console", "line"), entry("no-debugger", "line")),
    });
    repository.commit();

    expect(prune(CLEAN, ["--base", "main"]).code).toBe(0);
    expect(repository.read(BASELINE)).toBe(HELD);
  });
});

describe("holdline oxlint prune refuses with 2, writing nothing", () => {
  test.each([
    { args: ["--base", "HEAD"], names: "no oxlint-baseline.json committed at `HEAD`" },
    { args: ["--base", "no-such-ref"], names: "`no-such-ref` names no commit" },
  ])("with no baseline to start from: $names", ({ args, names }) => {
    project(null);
    const ran = prune(CLEAN, args);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain(names);
    expect(ran.stderr).toContain("`holdline oxlint init`");
    expect(present()).toBe(false);
  });

  test("with no baseline at HEAD to cap the base's with, the base holding one", () => {
    project(HELD);
    git(repository.dir, ["switch", "--quiet", "--create", "work"]);
    rmSync(path.join(repository.dir, BASELINE));
    repository.commit();
    const ran = prune(CLEAN, ["--base", "main"]);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain("no oxlint-baseline.json committed at `HEAD`");
    expect(present()).toBe(false);
  });

  const twice = entry("no-console", "line");

  test.each([
    {
      baseline: HELD.replace("holdline@0.1.0", "holdline@0.5.0"),
      names: ["newer-release", "pgrade holdline"],
    },
    {
      baseline: baselineOf(twice, entry("no-var", "line", { count: 3 })).replace(
        '"count": 3',
        '"count": "3"',
      ),
      names: ["invalid", "entries[1].count"],
    },
    { baseline: baselineOf(twice, twice), names: ["src/a.ts no-console line"] },
  ])("a base baseline it cannot read, naming $names", ({ baseline, names }) => {
    project(baseline);
    const ran = prune();
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    for (const name of names) {
      expect(ran.stderr).toContain(name);
    }
    expect(repository.read(BASELINE)).toBe(baseline);
  });

  test.each([
    { input: "", terminal: false, names: "no Oxlint report on stdin" },
    { input: "{oops", terminal: false, names: "not JSON" },
    { input: '{"files":[]}', terminal: false, names: "not Oxlint's report" },
    { input: "", terminal: true, names: "stdin is a terminal" },
    {
      input: reportOf(3),
      terminal: false,
      names: "Oxlint linted 3 files; holdline reads the directives of 1",
    },
  ])("naming $names", ({ input, terminal, names }) => {
    project(STALE);
    const ran = runHoldline(["oxlint", "prune", "--base", "HEAD"], {
      cwd: repository.dir,
      input,
      terminal,
    });
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain(names);
    expect(repository.read(BASELINE)).toBe(STALE);
  });
});

describe("holdline --help", () => {
  /** The help wraps long lines: compared with the spaces collapsed. */
  const help = (args: readonly string[]): string => {
    const ran = runHoldline(args, { cwd: repository.dir, input: "" });
    return `${ran.stdout}${ran.stderr}`.replaceAll(/\s+/gu, " ");
  };

  test("lists prune in the oxlint group", () => {
    expect(help(["oxlint", "--help"])).toContain(
      "prune [options] Rewrite oxlint-baseline.json from the base's, lowered to what the code has",
    );
  });

  test("shows --base, with no default", () => {
    const shown = help(["oxlint", "prune", "--help"]);
    expect(shown).toContain("--base <ref>");
    expect(shown).not.toContain("(default:");
  });
});
