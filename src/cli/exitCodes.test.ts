// Each command declares exactly the exit codes it can answer: the `verdicts` of its contract in
// `holdline --json-schema` and the detailed list of its help both say the codes of the table below.
// 0 and 64 are every command's, so neither reading counts them. A person then reads each code with
// its label in the command's help, and a tool in the usage spec and the reference.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Schema } from "effect";
import { describe, expect, test } from "vitest";
import { runHoldline } from "./testing/runHoldline.js";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** The members of the catalogue read here. */
const Catalogue = Schema.Struct({
  commands: Schema.Array(
    Schema.Struct({
      name: Schema.Array(Schema.String),
      verdicts: Schema.Array(Schema.Number),
    }),
  ),
});

const TABLE = [
  { command: "oxlint check", codes: [1, 2] },
  { command: "oxlint init", codes: [1, 2] },
  { command: "oxlint prune", codes: [2] },
  { command: "oxlint raise", codes: [1, 2] },
  { command: "tsconfig check", codes: [1, 2] },
  { command: "tsconfig init", codes: [2] },
  { command: "tsconfig prune", codes: [2] },
  { command: "tsconfig raise", codes: [2] },
  { command: "knip check", codes: [1, 2] },
  { command: "knip init", codes: [2] },
  { command: "knip prune", codes: [2] },
  { command: "knip raise", codes: [2] },
];

/** The stdout of a call that answers 0. */
function printed(...args: readonly string[]): string {
  const { code, stdout } = runHoldline(args, { cwd: ROOT, input: "" });
  expect(code).toBe(0);
  return stdout;
}

const catalogue = Schema.decodeUnknownSync(Catalogue)(JSON.parse(printed("--json-schema")));

/** The codes of the lines `- <code>` of a help's detailed list, without 0 and 64. */
const listedCodes = (help: string): readonly number[] =>
  [...help.matchAll(/^- (?<code>\d+)/gmu)]
    .map((match) => Number(match.groups?.["code"]))
    .filter((code) => code !== 0 && code !== 64);

test("the table names every command of the catalogue and no other", () => {
  const held = catalogue.commands.map(({ name }) => name.join(" "));
  held.sort();
  const listed = TABLE.map(({ command }) => command);
  listed.sort();
  expect(held).toStrictEqual(listed);
});

describe("a command declares the codes it can answer", () => {
  test.each(TABLE)("$command: $codes", ({ command, codes }) => {
    const entry = catalogue.commands.find(({ name }) => name.join(" ") === command);
    expect(entry?.verdicts).toStrictEqual(codes);
    expect(listedCodes(printed(...command.split(" "), "--help"))).toStrictEqual(codes);
  });
});

/** The label of 0 and of each code a command declares. */
const LABELS = new Map([
  [0, "done: nothing fails, or the file is written"],
  [1, "something fails"],
  [2, "refused: an input cannot be used"],
]);

/** The lines of a committed file. */
const committed = (file: string): readonly string[] =>
  readFileSync(new URL(file, `file://${ROOT}`), "utf8").split("\n");

/** The lines inside the block that the line starting with `opening` opens and `closing` ends. */
function blockOf(lines: readonly string[], opening: string, closing: string): readonly string[] {
  const start = lines.findIndex((line) => line.startsWith(opening));
  expect(start).toBeGreaterThanOrEqual(0);
  return lines.slice(start + 1, lines.indexOf(closing, start));
}

const isExitCode = (line: string): boolean => line.trimStart().startsWith("exit_code ");

describe("the usage spec, holdline.usage.kdl, labels the exit codes", () => {
  const spec = committed("holdline.usage.kdl");

  test.each(TABLE)("$command: as the last nodes of its block", ({ command, codes }) => {
    const [tool = "", name = ""] = command.split(" ");
    const block = blockOf(blockOf(spec, `cmd ${tool} `, "}"), `    cmd ${name} `, "    }").map(
      (line) => line.trim(),
    );
    const nodes = [0, ...codes].map((code) => `exit_code ${code} "${LABELS.get(code)}"`);
    expect(block.slice(-nodes.length)).toStrictEqual(nodes);
    expect(block.filter((line) => isExitCode(line))).toStrictEqual(nodes);
  });

  test("the program's 64 and 70 at the root, in place of a text", () => {
    expect(spec.filter((line) => line.startsWith("exit_code "))).toStrictEqual([
      'exit_code 64 "refused: an unknown command, an undeclared argument or option, an input that does not decode"',
      'exit_code 70 "defect: what no command declared, a bug"',
    ]);
    expect(spec.filter((line) => line.includes("after_long_help"))).toStrictEqual([]);
    expect(spec).toContain('min_usage_version "1.0.0"');
  });

  test("and no other exit code", () => {
    const declared = TABLE.reduce((total, { codes }) => total + codes.length + 1, 2);
    expect(spec.filter((line) => isExitCode(line))).toHaveLength(declared);
  });
});

test("the reference has an Exit Status table for the program, each group and each command", () => {
  const headings = committed("docs/cli/reference.md").filter((line) =>
    /^#+ Exit Status$/u.test(line),
  );
  expect(headings).toHaveLength(16);
});

describe("a command's help lists its codes after its options and before its examples", () => {
  test.each([
    {
      command: "oxlint check",
      block: [
        "Exit codes:",
        "  0  done: nothing fails, or the file is written",
        "  1  something fails",
        "  2  refused: an input cannot be used",
      ],
    },
    {
      command: "knip prune",
      block: [
        "Exit codes:",
        "  0  done: nothing fails, or the file is written",
        "  2  refused: an input cannot be used",
      ],
    },
  ])("$command", ({ command, block }) => {
    const help = printed(...command.split(" "), "--help");
    const [beforeExamples = ""] = help.split("\nExamples:\n");
    expect(beforeExamples).not.toBe(help);
    expect(beforeExamples.endsWith(`\n\n${block.join("\n")}\n`)).toBe(true);
    expect(beforeExamples).toContain("\nOptions:\n");
  });
});
