// Each command declares exactly the exit codes it can answer: the `verdicts` of its contract in
// `holdline --json-schema` and the detailed list of its help both say the codes of the table below.
// 0 and 64 are every command's, so neither reading counts them.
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
