// `--base <ref>` on `check` and `prune` of oxlint, tsconfig and knip, run as a project runs them: a
// call without it is refused with 64 before anything is read; `check` refuses with 2 a ref that
// names no commit, including `origin/main` in a shallow clone that holds no such branch, and a
// baseline committed at the base that it cannot read, each leaving the working copy's bytes.
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { fixtureRepository, git } from "../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import { finding, reportText } from "./testing/knipReports.js";
import { reportOf } from "./testing/oxlintReports.js";
import { runHoldline } from "./testing/runHoldline.js";
import {
  baselineOf as tsconfigBaselineOf,
  entry as tsconfigEntry,
  projectWith,
  resolvedOf,
  STRICTEST,
} from "./testing/tsconfigProject.js";

/** What a tool needs to be run in a fixture repository: how to build one that passes against its
 *  own commit, what its report is, and the baselines a base can hold that cannot be read. */
interface Tool {
  readonly name: "oxlint" | "tsconfig" | "knip";
  readonly baselineFile: string;
  readonly input: string;
  /** A repository, committed, holding a baseline that passes. */
  readonly make: () => FixtureRepository;
  /** A baseline text for each way the base's can be unreadable, with what the refusal names. */
  readonly unreadable: readonly { readonly text: string; readonly names: readonly string[] }[];
}

const OXLINT_CLEAN = holdline.write("oxlint-baseline", { entries: [] });
const KNIP_CLEAN = holdline.write("knip-baseline", { entries: [] });

type OxlintEntry = Parameters<typeof holdline.write<"oxlint-baseline">>[1]["entries"][number];

const oxlintEntry = (rule: string, count = 1): OxlintEntry => ({
  file: "src/a.ts",
  rule,
  kind: "line",
  count,
  reason: "debt",
});

const TOOLS: readonly Tool[] = [
  {
    name: "oxlint",
    baselineFile: "oxlint-baseline.json",
    input: reportOf(1),
    make: (): FixtureRepository => {
      const repository = fixtureRepository();
      repository.write({
        "src/a.ts": "export const one = 1;\n",
        "oxlint-baseline.json": OXLINT_CLEAN,
      });
      repository.commit();
      return repository;
    },
    unreadable: [
      {
        text: holdline
          .write("oxlint-baseline", { entries: [] })
          .replace("holdline@0.1.0", "holdline@0.5.0"),
        names: ["newer-release", "pgrade holdline"],
      },
      {
        text: holdline
          .write("oxlint-baseline", {
            entries: [oxlintEntry("no-console"), oxlintEntry("no-var", 2)],
          })
          .replace('"count": 2', '"count": "2"'),
        names: ["invalid", "entries[1].count"],
      },
      {
        text: holdline.write("oxlint-baseline", {
          entries: [oxlintEntry("no-console"), oxlintEntry("no-console", 2)],
        }),
        names: ["src/a.ts no-console line"],
      },
    ],
  },
  {
    name: "tsconfig",
    baselineFile: "tsconfig-baseline.json",
    input: resolvedOf(STRICTEST),
    make: (): FixtureRepository => {
      const project = projectWith(STRICTEST);
      project.commit();
      return project;
    },
    unreadable: [
      {
        text: tsconfigBaselineOf(["tsconfig.json"]).replace("holdline@0.1.0", "holdline@0.5.0"),
        names: ["newer-release", "pgrade holdline"],
      },
      {
        text: tsconfigBaselineOf(
          ["tsconfig.json"],
          [tsconfigEntry("skipLibCheck"), tsconfigEntry("skipLibCheck")],
        ),
        names: ["tsconfig.json skipLibCheck"],
      },
    ],
  },
  {
    name: "knip",
    baselineFile: "knip-baseline.json",
    input: reportText([]),
    make: (): FixtureRepository => {
      const repository = fixtureRepository();
      repository.write({ "knip-baseline.json": KNIP_CLEAN });
      repository.commit();
      return repository;
    },
    unreadable: [
      {
        text: KNIP_CLEAN.replace("holdline@0.1.0", "holdline@0.5.0"),
        names: ["newer-release", "pgrade holdline"],
      },
      {
        text: holdline.write("knip-baseline", {
          entries: [
            { ...finding("src/b.ts exports unusedB"), reason: "debt" },
            { ...finding("src/b.ts exports unusedB"), reason: "again" },
          ],
        }),
        names: ["src/b.ts exports unusedB"],
      },
    ],
  },
];

/** The arguments of a call: the tool's group, the command, then `rest`. */
const callOf = (tool: Tool, command: "check" | "prune", rest: readonly string[]): string[] => [
  tool.name,
  command,
  ...rest,
];

const repositories: FixtureRepository[] = [];
const folders: string[] = [];

afterEach(() => {
  for (const repository of repositories.splice(0)) {
    repository.remove();
  }
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
});

/** A repository of `tool`, removed after the test. */
function repositoryOf(tool: Tool): FixtureRepository {
  const repository = tool.make();
  repositories.push(repository);
  return repository;
}

const commands = TOOLS.flatMap((tool) =>
  (["check", "prune"] as const).map((command) => ({
    tool,
    command,
    label: `${tool.name} ${command}`,
  })),
);

describe("a check or prune without --base", () => {
  test.each(commands)("$label exits 64 naming --base, printing no verdict", ({ tool, command }) => {
    const repository = repositoryOf(tool);
    const before = repository.read(tool.baselineFile);
    const ran = runHoldline(callOf(tool, command, []), { cwd: repository.dir, input: tool.input });
    expect(ran.code).toBe(64);
    expect(ran.stdout).toBe("");
    expect(ran.stderr).toContain("--base");
    expect(ran.stderr).toBe(
      "error: required option '--base <ref>' not specified\nRun `holdline --help` for usage.\n",
    );
    expect(repository.read(tool.baselineFile)).toBe(before);
  });

  test.each(commands)("$label --help names --base, with no HEAD default", ({ tool, command }) => {
    const repository = repositoryOf(tool);
    const ran = runHoldline([tool.name, command, "--help"], { cwd: repository.dir, input: "" });
    const shown = `${ran.stdout}${ran.stderr}`.replaceAll(/\s+/gu, " ");
    expect(shown).toContain("--base <ref>");
    expect(shown).not.toContain('(default: "HEAD")');
  });
});

describe("check --base with a ref that names no commit", () => {
  test.each(TOOLS)("$name: exits 2 naming the ref, then answers base-unresolved", (tool) => {
    const repository = repositoryOf(tool);
    const before = repository.read(tool.baselineFile);
    const ran = runHoldline(callOf(tool, "check", ["--base", "origin/nope"]), {
      cwd: repository.dir,
      input: tool.input,
    });
    expect(ran.code).toBe(2);
    expect(ran.stdout).toBe("");
    expect(ran.stderr).toContain("`origin/nope` names no commit");
    expect(ran.stderr).toContain("--base");
    const json = runHoldline(callOf(tool, "check", ["--base", "origin/nope", "--json"]), {
      cwd: repository.dir,
      input: tool.input,
    });
    expect(json.code).toBe(2);
    expect(holdline.parseDocument(json.stdout)).toMatchObject({
      ok: true,
      value: { command: "check", ok: false, refused: { reason: "base-unresolved" } },
    });
    expect(repository.read(tool.baselineFile)).toBe(before);
  });

  test.each(TOOLS)("$name: exits 2 for origin/main in a shallow clone without it", (tool) => {
    const source = repositoryOf(tool);
    git(source.dir, ["branch", "other"]);
    const parent = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-clone-")));
    folders.push(parent);
    const clone = path.join(parent, "clone");
    git(parent, [
      "clone",
      "--quiet",
      "--depth",
      "1",
      "--single-branch",
      "--branch",
      "other",
      `file://${source.dir}`,
      clone,
    ]);
    const ran = runHoldline(callOf(tool, "check", ["--base", "origin/main", "--json"]), {
      cwd: clone,
      input: tool.input,
    });
    expect(ran.code).toBe(2);
    expect(holdline.parseDocument(ran.stdout)).toMatchObject({
      ok: true,
      value: { refused: { reason: "base-unresolved" } },
    });
    expect(readFileSync(path.join(clone, tool.baselineFile), "utf8")).toBe(
      source.read(tool.baselineFile),
    );
  });
});

describe("check --base HEAD", () => {
  test.each(TOOLS)("$name: passes, naming the ref and the full commit in its answer", (tool) => {
    const repository = repositoryOf(tool);
    const ran = runHoldline(callOf(tool, "check", ["--base", "HEAD", "--json"]), {
      cwd: repository.dir,
      input: tool.input,
    });
    expect(ran.code).toBe(0);
    expect(holdline.parseDocument(ran.stdout)).toMatchObject({
      ok: true,
      value: {
        ok: true,
        base: { ref: "HEAD", commit: git(repository.dir, ["rev-parse", "HEAD"]).trim() },
      },
    });
  });
});

describe("check --base with a baseline committed at the base that cannot be read", () => {
  const cases = TOOLS.flatMap((tool) =>
    tool.unreadable.map((variant) => ({
      tool,
      ...variant,
      label: `${tool.name}: ${variant.names.join(", ")}`,
    })),
  );

  test.each(cases)(
    "$label: exits 2 naming the base, the working copy unchanged",
    ({ tool, text, names }) => {
      const repository = repositoryOf(tool);
      // The base is a commit that holds the unreadable baseline; HEAD holds the readable one.
      const before = repository.read(tool.baselineFile);
      repository.write({ [tool.baselineFile]: text });
      repository.commit("unreadable");
      git(repository.dir, ["branch", "unreadable"]);
      repository.write({ [tool.baselineFile]: before });
      repository.commit("readable again");
      const ran = runHoldline(callOf(tool, "check", ["--base", "unreadable"]), {
        cwd: repository.dir,
        input: tool.input,
      });
      expect(ran.code).toBe(2);
      expect(ran.stdout).toBe("");
      expect(ran.stderr).toContain(`${tool.baselineFile} at \`unreadable\``);
      for (const name of names) {
        expect(ran.stderr).toContain(name);
      }
      expect(repository.read(tool.baselineFile)).toBe(before);
    },
  );
});
