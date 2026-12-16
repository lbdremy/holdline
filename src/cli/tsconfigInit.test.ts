// `holdline tsconfig init` run as a project runs it: in a fixture project, a resolved configuration
// on stdin, its exit code, stdout, stderr and the files' bytes the real ones. The tsc outputs piped
// are written by hand here, as tsc 7.0.2 prints them; tsconfigRealTsc.test.ts pipes the real one.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { holdline } from "../contracts/holdline.js";
import { STRICTEST_SET } from "../core/tsconfig/strictest.logic.js";
import {
  answerOf,
  baselineOf,
  entry,
  keysOf,
  resolvedOf,
  STRICTEST,
  tsconfigProject,
} from "./testing/tsconfigProject.js";
import type { TsconfigProject } from "./testing/tsconfigProject.js";

const BASELINE = "tsconfig-baseline.json";

const FAMILY = STRICTEST_SET.filter(({ family }) => family).map(({ option }) => option);

/** The options `init` adds to the spec's configuration under TypeScript 7.0.2, in the set's order:
 *  all but the family, the ones tsc 7.0.2 turns on, and `skipLibCheck`, which the file sets. */
const ADDED = [
  "noUncheckedIndexedAccess",
  "exactOptionalPropertyTypes",
  "noPropertyAccessFromIndexSignature",
  "noImplicitOverride",
  "noImplicitReturns",
  "noFallthroughCasesInSwitch",
  "noUnusedLocals",
  "noUnusedParameters",
  "allowUnreachableCode",
  "allowUnusedLabels",
  "verbatimModuleSyntax",
  "isolatedModules",
  "erasableSyntaxOnly",
  "isolatedDeclarations",
];

/** The spec's tsconfig.json: a comment, a trailing comma, `strict`, `skipLibCheck` and
 *  `declaration`, and no other option of the set. */
const SPEC_LINES = [
  "{",
  "  // The project's options.",
  '  "compilerOptions": {',
  '    "strict": true,',
  '    "skipLibCheck": true, // a dependency\'s types fail',
  '    "declaration": true,',
  "  },",
  "}",
];

const SPEC_PIPE = resolvedOf({ strict: true, skipLibCheck: true, declaration: true });

const projects: TsconfigProject[] = [];

afterEach(() => {
  for (const project of projects.splice(0)) {
    project.remove();
  }
});

/** A project holding `files`, TypeScript 7.0.2 installed unless `typescript` says otherwise, and
 *  the baseline `baseline` (`null`: none), removed after the test. */
function projectOf(
  files: Readonly<Record<string, string>>,
  setup: { readonly typescript?: string | null; readonly baseline?: string | null } = {},
): TsconfigProject {
  const { typescript = "7.0.2", baseline = null } = setup;
  const project = tsconfigProject({ files, typescript, baseline });
  projects.push(project);
  return project;
}

/** The bytes of `files` in `project`, `(none)` for one that is not there. */
const bytes = (project: TsconfigProject, files: readonly string[]): readonly string[] =>
  files.map((file) => {
    const at = path.join(project.dir, file);
    return existsSync(at) ? readFileSync(at, "utf8") : "(none)";
  });

/** The text of `file` in `project`. */
const textOf = (project: TsconfigProject, file: string): string =>
  readFileSync(path.join(project.dir, file), "utf8");

/** The value `init` writes for `option`: its strictest, `false` for the two options that allow. */
const strictestOf = (option: string): string =>
  String(option !== "allowUnreachableCode" && option !== "allowUnusedLabels");

describe("holdline tsconfig init on the spec's configuration", () => {
  test("adds every other option at its strictest, keeps every line, and lists skipLibCheck as debt", () => {
    const project = projectOf({ "tsconfig.json": `${SPEC_LINES.join("\n")}\n` });
    const ran = project.holdline(["init"], SPEC_PIPE);
    expect(ran).toStrictEqual({
      code: 0,
      stdout: [
        `✓ tsconfig.json: added ${ADDED.join(", ")} (TypeScript 7.0.2)`,
        `✓ wrote ${BASELINE}: tsconfig.json with 1 exception, each with the reason \`debt\``,
        "  skipLibCheck",
        "  Run `tsc` and fix what the added options reveal.",
        "",
      ].join("\n"),
      stderr: "",
    });
    // Every original line, in order and unchanged, the added options after the last property.
    expect(textOf(project, "tsconfig.json").split("\n")).toStrictEqual([
      ...SPEC_LINES.slice(0, 6),
      ...ADDED.map((option) => `    "${option}": ${strictestOf(option)},`),
      ...SPEC_LINES.slice(6),
      "",
    ]);
  });

  test("writes the baseline stamped 0.1.0, $schema then $comment, read back by parseDocument", () => {
    const project = projectOf({ "tsconfig.json": `${SPEC_LINES.join("\n")}\n` });
    expect(project.holdline(["init"], SPEC_PIPE).code).toBe(0);
    const text = textOf(project, BASELINE);
    expect(keysOf(text).slice(0, 2)).toStrictEqual(["$schema", "$comment"]);
    expect(text).toContain(
      '"$schema": "https://unpkg.com/@lbdremy/holdline@0.1.0/json/tsconfig-baseline.schema.json"',
    );
    expect(holdline.parseDocument(text)).toStrictEqual({
      ok: true,
      format: "tsconfig-baseline",
      stamp: "0.3.0",
      upgradedFrom: "0.1.0",
      value: { config: "tsconfig.json", entries: [{ option: "skipLibCheck", reason: "debt" }] },
    });
  });

  test("answers --json with what it wrote, as a tsconfig-answer", () => {
    const project = projectOf({ "tsconfig.json": `${SPEC_LINES.join("\n")}\n` });
    const ran = project.holdline(["init", "--json"], SPEC_PIPE);
    expect(ran).toMatchObject({ code: 0, stderr: "" });
    expect(keysOf(ran.stdout)[0]).toBe("$schema");
    expect(answerOf(ran.stdout)).toMatchObject({
      tool: "tsconfig",
      command: "init",
      ok: true,
      typescript: "7.0.2",
      written: { file: BASELINE, added: ADDED, accepted: ["skipLibCheck"], entries: 1, debt: 1 },
    });
  });
});

describe("holdline tsconfig init and the strict family", () => {
  // TypeScript 7.0.2 turns strict on by default, so a configuration without it needs none written:
  // the first case runs with the release that does not.
  test("a configuration without strict gains strict: true and no member by name (--typescript 5.9.3, where strict is off by default)", () => {
    const project = projectOf(
      { "tsconfig.json": '{\n  "compilerOptions": {\n    "declaration": true\n  }\n}\n' },
      { typescript: null },
    );
    const ran = project.holdline(
      ["init", "--typescript", "5.9.3"],
      resolvedOf({ declaration: true }),
    );
    expect(ran.code).toBe(0);
    const config = textOf(project, "tsconfig.json");
    expect(config).toContain('    "declaration": true,\n    "strict": true,\n');
    expect(FAMILY.filter((option) => config.includes(`"${option}"`))).toStrictEqual([]);
    expect(textOf(project, BASELINE)).toContain('"entries": []');
  });

  test.each(["7.0.2", "5.9.3"])(
    "strict: false stays, no member is added, and each member is debt (--typescript %s)",
    (typescript) => {
      const project = projectOf(
        { "tsconfig.json": '{\n  "compilerOptions": {\n    "strict": false\n  }\n}\n' },
        { typescript: null },
      );
      const ran = project.holdline(
        ["init", "--typescript", typescript],
        resolvedOf({ strict: false }),
      );
      expect(ran.code).toBe(0);
      const config = textOf(project, "tsconfig.json");
      expect(config).toContain('"strict": false');
      expect(FAMILY.filter((option) => config.includes(`"${option}"`))).toStrictEqual([]);
      const baseline = textOf(project, BASELINE);
      expect(FAMILY.filter((option) => !baseline.includes(`"option": "${option}"`))).toStrictEqual(
        [],
      );
    },
  );
});

describe("holdline tsconfig init beside other configurations", () => {
  const LISTED = baselineOf(
    ["tsconfig.json"],
    [entry("skipLibCheck", "A dependency's types fail.")],
  );
  const FILES = {
    "tsconfig.json":
      '{\n  "compilerOptions": {\n    "strict": true,\n    "skipLibCheck": true\n  }\n}\n',
    "tsconfig.test.json":
      '{\n  "extends": "./tsconfig.json",\n  "compilerOptions": { "noUnusedParameters": false }\n}\n',
  };

  test("lists tsconfig.test.json with its debt, leaves tsconfig.json's entry, and refuses a second init", () => {
    const project = projectOf(FILES, { baseline: LISTED });
    const first = project.holdline(
      ["init", "--project", "tsconfig.test.json"],
      resolvedOf({ ...STRICTEST, noUnusedParameters: false }),
    );
    expect(first.code).toBe(0);
    expect(holdline.parseDocument(textOf(project, BASELINE))).toMatchObject({
      ok: true,
      value: {
        configs: ["tsconfig.json", "tsconfig.test.json"],
        entries: [
          entry("skipLibCheck", "A dependency's types fail."),
          entry("noUnusedParameters", "debt", "tsconfig.test.json"),
        ],
      },
    });
    const held = ["tsconfig.json", "tsconfig.test.json", BASELINE];
    const before = bytes(project, held);
    const again = project.holdline(["init"], resolvedOf({ strict: true, skipLibCheck: true }));
    expect(again).toMatchObject({ code: 2, stdout: "" });
    expect(again.stderr).toContain("holdline tsconfig prune");
    expect(bytes(project, held)).toStrictEqual(before);
  });
});

describe("holdline tsconfig init refuses what it cannot trust, writing neither file", () => {
  const FILE = { "tsconfig.json": `${SPEC_LINES.join("\n")}\n` };
  const HELD = ["tsconfig.json", BASELINE];

  test.each([
    { name: "empty stdin", input: "", reason: "stdin-empty" },
    { name: "{oops", input: "{oops", reason: "not-json" },
    {
      name: "an Oxlint report",
      input: JSON.stringify({ diagnostics: [], number_of_files: 1 }),
      reason: "not-resolved-config",
    },
    {
      name: "tsc's error text",
      input: "tsconfig.json(1,1): error TS1005: '{' expected.\n",
      reason: "not-json",
    },
  ])("$name: $reason", ({ input, reason }) => {
    const project = projectOf(FILE);
    const ran = project.holdline(["init", "--json"], input);
    expect(ran.code).toBe(2);
    expect(answerOf(ran.stdout)).toMatchObject({ ok: false, refused: { reason } });
    expect(bytes(project, HELD)).toStrictEqual([FILE["tsconfig.json"], "(none)"]);
  });

  test("a terminal: stdin-terminal", () => {
    const project = projectOf(FILE);
    const ran = project.holdline(["init"], "", true);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain("stdin is a terminal, not a pipe");
    expect(bytes(project, HELD)).toStrictEqual([FILE["tsconfig.json"], "(none)"]);
  });

  test("tsconfig.json's pipe named as tsconfig.test.json names the option, both values and the file", () => {
    const project = projectOf({
      ...FILE,
      "tsconfig.test.json":
        '{ "extends": "./tsconfig.json", "compilerOptions": { "noUnusedLocals": true } }',
    });
    const ran = project.holdline(["init", "--project", "./tsconfig.test.json"], SPEC_PIPE);
    expect(ran).toStrictEqual({
      code: 2,
      stdout: "",
      stderr:
        "✗ tsconfig.test.json sets noUnusedLocals: true; the piped configuration has noUnusedLocals: false. Pipe `tsc --showConfig -p tsconfig.test.json`.\n",
    });
    expect(bytes(project, HELD)).toStrictEqual([FILE["tsconfig.json"], "(none)"]);
  });

  test.each([
    { name: "a missing --project", files: {}, says: "missing.json does not exist here" },
    {
      name: "a named file that is not JSON with comments",
      files: { "missing.json": "{ oops" },
      says: "missing.json is not JSON with comments",
    },
  ])("$name names the file", ({ files, says }) => {
    const project = projectOf({ ...FILE, ...files });
    const ran = project.holdline(["init", "--project", "missing.json"], SPEC_PIPE);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain(says);
    expect(bytes(project, HELD)).toStrictEqual([FILE["tsconfig.json"], "(none)"]);
  });

  test("a baseline it cannot read, naming the failure", () => {
    const project = projectOf(FILE, { baseline: '{ "configs": 7 }' });
    const ran = project.holdline(["init"], SPEC_PIPE);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain(`${BASELINE} cannot be read`);
    expect(bytes(project, HELD)).toStrictEqual([FILE["tsconfig.json"], '{ "configs": 7 }']);
  });
});
