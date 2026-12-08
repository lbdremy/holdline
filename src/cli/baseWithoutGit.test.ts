// `check` and `prune` of every tool where git does not answer, run as a project runs them: in a
// folder outside any repository, and with no git on the PATH. `check` without `--base` compares
// with no base and says why on its last line, pass or fail, its answer holding `noBase` and neither
// `base` nor `grown`; a `--base` given there, and every `prune`, is refused with `no-git`, writing
// nothing. Oxlint's `check` reads git's file list whatever the base, and keeps its own refusal.
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { fixtureRepository } from "../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import { reportText } from "./testing/knipReports.js";
import { reportOf } from "./testing/oxlintReports.js";
import { runHoldline } from "./testing/runHoldline.js";
import type { Ran } from "./testing/runHoldline.js";
import { projectWith, resolvedOf, STRICTEST } from "./testing/tsconfigProject.js";

/** A tool as these tests run it: its baseline, the input that passes, and a folder that holds a
 *  baseline it passes against, made in a fresh repository. */
interface Tool {
  readonly name: "oxlint" | "tsconfig" | "knip";
  readonly baselineFile: string;
  readonly input: string;
  readonly make: () => FixtureRepository;
}

const OXLINT: Tool = {
  name: "oxlint",
  baselineFile: "oxlint-baseline.json",
  input: reportOf(1),
  make: (): FixtureRepository => {
    const repository = fixtureRepository();
    repository.write({
      "src/a.ts": "export const one = 1;\n",
      "oxlint-baseline.json": holdline.write("oxlint-baseline", { entries: [] }),
    });
    return repository;
  },
};

const TOOLS: readonly Tool[] = [
  OXLINT,
  {
    name: "tsconfig",
    baselineFile: "tsconfig-baseline.json",
    input: resolvedOf(STRICTEST),
    make: () => projectWith(STRICTEST),
  },
  {
    name: "knip",
    baselineFile: "knip-baseline.json",
    input: reportText([]),
    make: (): FixtureRepository => {
      const repository = fixtureRepository();
      repository.write({ "knip-baseline.json": holdline.write("knip-baseline", { entries: [] }) });
      return repository;
    },
  },
];

/** The tools whose `check` needs nothing of git but the base. */
const UNBASED = TOOLS.filter((tool) => tool !== OXLINT);

const NOT_A_REPOSITORY = "– not compared with a base: not a git repository";

const folders: FixtureRepository[] = [];
const paths: string[] = [];

afterEach(() => {
  for (const folder of folders.splice(0)) {
    folder.remove();
  }
  for (const each of paths.splice(0)) {
    rmSync(each, { recursive: true, force: true });
  }
});

/** `tool`'s folder, outside any repository: its fresh repository without its `.git`. */
function outsideGit(tool: Tool): FixtureRepository {
  const folder = tool.make();
  folders.push(folder);
  rmSync(path.join(folder.dir, ".git"), { recursive: true, force: true });
  return folder;
}

/** `holdline <tool> <call>` in `folder`, the tool's input on stdin. */
const run = (tool: Tool, folder: FixtureRepository, call: readonly string[]): Ran =>
  runHoldline([tool.name, ...call], { cwd: folder.dir, input: tool.input });

/** The answer a `--json` run printed, whatever the tool. */
function answerOf(text: string): Readonly<Record<string, unknown>> {
  const read = holdline.parseDocument(text);
  if (!read.ok || typeof read.value !== "object" || read.value === null) {
    throw new Error("not one of holdline's answers");
  }
  return read.value;
}

describe("outside a git repository, check without --base", () => {
  test.each(UNBASED)("$name: passes, its last line saying it compared with no base", (tool) => {
    const folder = outsideGit(tool);
    const ran = run(tool, folder, ["check"]);
    expect([ran.code, ran.stderr]).toStrictEqual([0, ""]);
    expect(ran.stdout.trimEnd().split("\n").at(-1)).toBe(NOT_A_REPOSITORY);
    const json = run(tool, folder, ["check", "--json"]);
    expect(json.code).toBe(0);
    const answer = answerOf(json.stdout);
    expect(answer).toMatchObject({ ok: true, noBase: "not-a-repository" });
    expect([Object.hasOwn(answer, "base"), Object.hasOwn(answer, "grown")]).toStrictEqual([
      false,
      false,
    ]);
  });

  test("tsconfig: fails on a looser option, still ending with the line", () => {
    const looser = { ...STRICTEST, noUnusedLocals: false };
    const project = projectWith(looser);
    folders.push(project);
    rmSync(path.join(project.dir, ".git"), { recursive: true, force: true });
    const ran = runHoldline(["tsconfig", "check"], { cwd: project.dir, input: resolvedOf(looser) });
    expect(ran).toStrictEqual({
      code: 1,
      stdout: [
        "✗ looser than the strictest for TypeScript 7.0.2",
        "  tsconfig.json  noUnusedLocals  false  strictest: true",
        NOT_A_REPOSITORY,
        "",
      ].join("\n"),
      stderr: "",
    });
  });

  test("oxlint: keeps its refusal for git's file list, which it reads whatever the base", () => {
    const ran = run(OXLINT, outsideGit(OXLINT), ["check", "--json"]);
    expect(ran.code).toBe(2);
    expect(answerOf(ran.stdout)).toMatchObject({ refused: { reason: "no-file-list" } });
  });
});

describe("outside a git repository, a base is refused", () => {
  test.each(TOOLS)("$name: check --base origin/main exits 2, naming the cause", (tool) => {
    const folder = outsideGit(tool);
    const before = folder.read(tool.baselineFile);
    expect(run(tool, folder, ["check", "--base", "origin/main"])).toStrictEqual({
      code: 2,
      stdout: "",
      stderr: "✗ --base `origin/main`: not a git repository\n",
    });
    const json = run(tool, folder, ["check", "--base", "origin/main", "--json"]);
    expect(json.code).toBe(2);
    expect(answerOf(json.stdout)).toMatchObject({ refused: { reason: "no-git" } });
    expect(folder.read(tool.baselineFile)).toBe(before);
  });

  const prunes = TOOLS.flatMap((tool) =>
    [[], ["--base", "HEAD"]].map((base) => ({
      tool,
      base,
      label: `${tool.name} prune ${base.join(" ")}`,
    })),
  );

  test.each(prunes)("$label: exits 2, no-git, writing nothing", ({ tool, base }) => {
    const folder = outsideGit(tool);
    const before = folder.read(tool.baselineFile);
    const ran = run(tool, folder, ["prune", ...base, "--json"]);
    expect(ran.code).toBe(2);
    expect(answerOf(ran.stdout)).toMatchObject({ command: "prune", refused: { reason: "no-git" } });
    const text = run(tool, folder, ["prune", ...base]);
    expect(text).toMatchObject({ code: 2, stdout: "" });
    expect(text.stderr).toMatch(/^✗ .*: not a git repository\n$/u);
    expect(folder.read(tool.baselineFile)).toBe(before);
  });
});

describe("with no git on the PATH, in a repository", () => {
  /** `holdline <tool> <call>` in `tool`'s repository, committed, the tool's input on stdin, in an
   *  environment whose PATH is an empty folder: node is run by its path, git is found nowhere. */
  function withoutGit(tool: Tool, call: readonly string[]): Ran {
    const folder = tool.make();
    folders.push(folder);
    folder.commit();
    const empty = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-no-path-")));
    paths.push(empty);
    const env = { PATH: empty };
    return runHoldline([tool.name, ...call], { cwd: folder.dir, input: tool.input, env });
  }

  test.each(UNBASED)("$name: check without --base says git was not found", (tool) => {
    const ran = withoutGit(tool, ["check"]);
    expect(ran.code).toBe(0);
    expect(ran.stdout.trimEnd().split("\n").at(-1)).toBe(
      "– not compared with a base: git not found",
    );
  });

  test.each(TOOLS)("$name: check --base HEAD is refused, git not found", (tool) => {
    expect(withoutGit(tool, ["check", "--base", "HEAD"])).toStrictEqual({
      code: 2,
      stdout: "",
      stderr: "✗ --base `HEAD`: git not found\n",
    });
  });
});
