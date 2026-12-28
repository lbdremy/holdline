// `holdline tsconfig split`, which the command line no longer has: a call of it is refused as any
// unknown command is, writing and removing nothing, and the committed usage spec and reference list
// the four commands of the group.
import { readFileSync } from "node:fs";
import path from "node:path";
import { Schema } from "effect";
import { describe, expect, test } from "vitest";
import { based, removedAfterEach } from "./testing/tsconfigCalls.js";
import {
  baselineOf,
  changedFiles,
  entry,
  filesOf,
  splitProject,
} from "./testing/tsconfigProject.js";
import type { TsconfigProject } from "./testing/tsconfigProject.js";

const kept = removedAfterEach();

const ROOT = "tsconfig.json";
const TEST = "tsconfig.test.json";
const SITE = "tsconfig.site.json";

const COMMANDS = ["check", "init", "prune", "raise"];

/** Three configurations listed in one old tsconfig-baseline.json, in the working copy and at
 *  HEAD. */
function oldFileProject(): TsconfigProject {
  const project = kept(splitProject({ [ROOT]: {}, [TEST]: {}, [SITE]: {} }));
  project.write({
    "tsconfig-baseline.json": baselineOf(
      [ROOT, SITE, TEST],
      [entry("skipLibCheck", "debt", ROOT), entry("skipLibCheck", "debt", TEST)],
    ),
  });
  based(project);
  return project;
}

/** The refusal of a call as a `--json` run prints it. */
const Refused = Schema.fromJsonString(
  Schema.Struct({
    kind: Schema.String,
    path: Schema.Array(Schema.String),
    expected: Schema.String,
  }),
);

/** The text of the committed `file`, given by its path from the repository's root. */
const committed = (file: string): string =>
  readFileSync(path.join(import.meta.dirname, "../..", file), "utf8");

describe("ac-unknown: holdline tsconfig split", () => {
  test("is refused as an unknown command, writing and removing no file", () => {
    const project = oldFileProject();
    const before = filesOf(project);
    expect(project.holdline(["split"], "")).toStrictEqual({
      code: 64,
      stdout: "",
      stderr: "error: unknown command 'split'\nRun `holdline --help` for usage.\n",
    });
    expect(changedFiles(before, filesOf(project))).toStrictEqual([]);
  });
});

describe("ac-unknown-json: holdline tsconfig split --json", () => {
  test("is refused with one line that lists the four commands, writing no file", () => {
    const project = oldFileProject();
    const before = filesOf(project);
    const { code, stdout, stderr } = project.holdline(["split", "--json"], "");
    expect({ code, stdout }).toStrictEqual({ code: 64, stdout: "" });
    expect(stderr.trimEnd().split("\n")).toHaveLength(1);
    expect(Schema.decodeUnknownSync(Refused)(stderr)).toStrictEqual({
      kind: "refused",
      path: ["split"],
      expected: `one of ${COMMANDS.join(", ")}`,
    });
    expect(changedFiles(before, filesOf(project))).toStrictEqual([]);
  });
});

describe("ac-listed: the commands of holdline tsconfig", () => {
  test("in the committed usage spec, are check, init, prune and raise", () => {
    const [, group = ""] = committed("holdline.usage.kdl").split("\ncmd tsconfig ");
    const [block = ""] = group.split("\n}");
    const lines = block.matchAll(/^ {4}cmd (?<name>\S+)/gmu);
    expect([...lines].map(({ groups }) => groups?.["name"])).toStrictEqual(COMMANDS);
  });

  test("in the committed reference, are check, init, prune and raise", () => {
    const headings = committed("docs/cli/reference.md").matchAll(
      /^## `holdline tsconfig (?<name>\S+)`$/gmu,
    );
    expect([...headings].map(({ groups }) => groups?.["name"])).toStrictEqual(COMMANDS);
  });
});
