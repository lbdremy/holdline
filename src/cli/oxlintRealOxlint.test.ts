// The three commands on the report the installed Oxlint writes for a fixture repository: Oxlint is
// run there with an argument list and no shell, and its stdout is piped into holdline. Its own exit
// code is never read: holdline judges. These are the contract check between the files holdline
// lists and the files Oxlint walks.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { fixtureRepository, git } from "../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import { runHoldline } from "./testing/runHoldline.js";
import type { Ran } from "./testing/runHoldline.js";

const OXLINT = fileURLToPath(new URL("../../node_modules/.bin/oxlint", import.meta.url));
const BASELINE = "oxlint-baseline.json";
const UNUSED_FLAG = "--report-unused-disable-directives-severity=error";

type Entry = Parameters<typeof holdline.write<"oxlint-baseline">>[1]["entries"][number];

/** An entry of count 1 and reason `debt`, in `file`. */
const entry = (file: string, rule: string, kind: Entry["kind"]): Entry => ({
  file,
  rule,
  kind,
  count: 1,
  reason: "debt",
});

const baselineOf = (...entries: readonly Entry[]): string =>
  holdline.write("oxlint-baseline", { entries });

const DIRECTIVE = "// oxlint-disable-next-line no-console\nconsole.log(1);\n";

/** A project with a directive and two diagnostics. */
const PROJECT = {
  "src/a.ts":
    "// oxlint-disable-next-line no-console -- logged on purpose\nconsole.log(1);\ndebugger;\n",
  "src/b.ts": "export const isMissing = (value: number): boolean => value === NaN;\n",
};

/** The baseline that accepts what `PROJECT` has. */
const HELD = baselineOf(
  { ...entry("src/a.ts", "no-console", "line"), reason: "logged on purpose" },
  entry("src/a.ts", "no-debugger", "diagnostic"),
  entry("src/b.ts", "use-isnan", "diagnostic"),
);

let repository: FixtureRepository;

beforeEach(() => {
  repository = fixtureRepository();
});

afterEach(() => {
  repository.remove();
});

/** What the installed Oxlint writes on stdout in the repository. */
function oxlintReport(args: readonly string[] = ["."]): string {
  const { stdout, error } = spawnSync(OXLINT, ["-f", "json", ...args], {
    cwd: repository.dir,
    encoding: "utf8",
  });
  if (error !== undefined) {
    throw error;
  }
  return stdout;
}

/** `holdline oxlint <command>`, `check` and `prune` with `--base HEAD`, the fixture committed. */
const holdlineOxlint = (command: string, input: string): Ran =>
  runHoldline(["oxlint", command, ...(command === "init" ? [] : ["--base", "HEAD"])], {
    cwd: repository.dir,
    input,
  });

/** The number of files the report says Oxlint linted. */
function linted(report: string): number {
  const read = holdline.parse["oxlint-report"](report);
  if (!read.ok) {
    throw new Error(read.failure.message);
  }
  return read.value.number_of_files;
}

const present = (): boolean => existsSync(path.join(repository.dir, BASELINE));

describe("holdline on the installed Oxlint's report", () => {
  test("init then check exit 0 and 0", () => {
    repository.write(PROJECT);
    repository.commit();
    const report = oxlintReport();
    expect(holdlineOxlint("init", report).code).toBe(0);
    expect(repository.read(BASELINE)).toBe(HELD);
    repository.commit();
    expect(holdlineOxlint("check", oxlintReport()).code).toBe(0);
  });

  test("a baseline matching the project passes check and keeps its bytes", () => {
    repository.write({ ...PROJECT, [BASELINE]: HELD });
    repository.commit();
    const head = git(repository.dir, ["rev-parse", "--short=7", "HEAD"]).trim();
    expect(holdlineOxlint("check", oxlintReport())).toStrictEqual({
      code: 0,
      stdout: `✓ oxlint: nothing past the baseline (3 entries, 2 debt), nothing grown since HEAD (${head})\n`,
      stderr: "",
    });
    expect(repository.read(BASELINE)).toBe(HELD);
  });

  test("writes a non-eslint plugin's rule as `plugin/rule`, the spelling directives use", () => {
    repository.write({
      ".oxlintrc.json":
        '{ "rules": { "typescript/no-explicit-any": "error", "unicorn/no-process-exit": "error" } }\n',
      "a.ts": "export const stop = (code: any): void => {\n  process.exit(code);\n};\n",
    });
    repository.commit();
    expect(holdlineOxlint("init", oxlintReport()).code).toBe(0);
    expect(repository.read(BASELINE)).toBe(
      baselineOf(
        entry("a.ts", "typescript/no-explicit-any", "diagnostic"),
        entry("a.ts", "unicorn/no-process-exit", "diagnostic"),
      ),
    );
  });

  test("counts an unused directive Oxlint reports under its own rule", () => {
    repository.write({
      "a.ts": "// oxlint-disable-next-line no-debugger\nexport const one = 1;\n",
    });
    repository.commit();
    expect(holdlineOxlint("init", oxlintReport([UNUSED_FLAG, "."])).code).toBe(0);
    expect(repository.read(BASELINE)).toBe(
      baselineOf(
        entry("a.ts", "no-debugger", "line"),
        entry("a.ts", "unused-disable-directive", "diagnostic"),
      ),
    );
  });
});

describe("the files holdline lists", () => {
  test("are those Oxlint linted, and init keeps the tracked and untracked .ts directives", () => {
    repository.write({
      ".gitignore": "ignored.ts\n",
      ".oxlintrc.json": '{ "ignorePatterns": ["vendored/"] }\n',
      "tracked.ts": DIRECTIVE,
      "ignored.ts": DIRECTIVE,
      "vendored/shim.ts": DIRECTIVE,
      "notes.md": DIRECTIVE,
    });
    repository.commit();
    repository.write({ "untracked.ts": DIRECTIVE });
    const report = oxlintReport();
    expect(linted(report)).toBe(2);
    expect(holdlineOxlint("init", report).code).toBe(0);
    expect(repository.read(BASELINE)).toBe(
      baselineOf(
        entry("tracked.ts", "no-console", "line"),
        entry("untracked.ts", "no-console", "line"),
      ),
    );
  });
});

describe("hidden files and folders", () => {
  test("are listed as Oxlint lints them, and init writes their entries", () => {
    repository.write({
      ".hidden.ts": "debugger;\n",
      ".github/scripts/release.js": "debugger;\n",
      ".storybook/main.ts": DIRECTIVE,
      "visible.ts": "export const one = 1;\n",
    });
    repository.commit();
    const report = oxlintReport();
    expect(linted(report)).toBe(4);
    expect(holdlineOxlint("init", report)).toMatchObject({ code: 0, stderr: "" });
    expect(repository.read(BASELINE)).toBe(
      baselineOf(
        entry(".github/scripts/release.js", "no-debugger", "diagnostic"),
        entry(".hidden.ts", "no-debugger", "diagnostic"),
        entry(".storybook/main.ts", "no-console", "line"),
      ),
    );
    repository.commit();
    expect(holdlineOxlint("check", oxlintReport()).code).toBe(0);
  });
});

describe("a report of part of the project", () => {
  const stale = baselineOf(entry("lib/b.ts", "no-console", "line"));

  const sources = { "src/a.ts": DIRECTIVE, "lib/b.ts": "export const one = 1;\n" };
  const refusal = "Oxlint linted 1 file; holdline reads the directives of 2.";

  /** Commits `files`, then pipes the report of `src` alone into `command`. */
  function partial(command: string, files: Readonly<Record<string, string>>): Ran {
    repository.write(files);
    repository.commit();
    return holdlineOxlint(command, oxlintReport(["src"]));
  }

  test.each(["check", "prune", "init"])(
    "makes %s exit 2, naming both numbers, the baseline unchanged",
    (command) => {
      const ran = partial(command, { ...sources, [BASELINE]: stale });
      expect(ran).toMatchObject({ code: 2, stdout: "" });
      expect(ran.stderr).toContain(refusal);
      expect(repository.read(BASELINE)).toBe(stale);
    },
  );

  test("makes init exit 2 without a baseline, and writes none", () => {
    const ran = partial("init", sources);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain(refusal);
    expect(present()).toBe(false);
  });
});
