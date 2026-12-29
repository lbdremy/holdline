// What holdline answered while it ran on its copy of the command library: the exit code, stdout and
// stderr of each call below, recorded in testing/keptAnswers.json.fixture before any import changed,
// so that the move to @lbdremy/command-contract is compared with it byte for byte. The recording is
// never regenerated: an intended difference is named here, as code. Both files go when the copy is
// deleted.
import { readFileSync } from "node:fs";
import { Schema } from "effect";
import { describe, expect, test } from "vitest";
import { packageVersion } from "../adapters/system/packageVersion.js";
import { hashOf } from "../adapters/testing/fixtureRepository.js";
import { raiseProject, REPORT } from "./testing/oxlintRaiseProject.js";
import { runHoldline } from "./testing/runHoldline.js";
import type { Ran } from "./testing/runHoldline.js";

const RECORDING = new URL("./testing/keptAnswers.json.fixture", import.meta.url);

const Recording = Schema.Record(
  Schema.String,
  Schema.Struct({ code: Schema.Number, stdout: Schema.String, stderr: Schema.String }),
);

const TOOLS = ["oxlint", "tsconfig", "knip"];
const COMMANDS = ["check", "prune", "raise", "init"];

/** `args`, then `args` with `--json`. */
const bothModes = (...args: readonly string[]): readonly (readonly string[])[] => [
  args,
  [...args, "--json"],
];

const CALLS: readonly (readonly string[])[] = [
  ["--help"],
  ...TOOLS.map((tool) => [tool, "--help"]),
  ...TOOLS.flatMap((tool) => COMMANDS.map((command) => [tool, command, "--help"])),
  ["--version"],
  [],
  ["--json-schema"],
  ...bothModes("frobnicate"),
  ...bothModes("--colour"),
  ...bothModes("oxlint", "check", "--colour"),
  ["--usage", "--colour"],
  ["oxlint", "check"],
  ["oxlint", "check", "--base", "-"],
  ["oxlint", "check", "--base=-"],
  ["oxlint", "raise", "--reason", "-"],
  ["oxlint", "raise", "--reason=-"],
];

const nameOf = (args: readonly string[]): string => ["holdline", ...args].join(" ");

/** The answer of `args` in a new project, with what changes from one run to the next replaced: the
 *  package's version, then HEAD's hash, in full and then short. */
function answerOf(args: readonly string[]): Ran {
  const project = raiseProject();
  try {
    project.commit();
    const { code, stdout, stderr } = runHoldline(args, {
      cwd: project.repository.dir,
      input: REPORT,
    });
    const hash = hashOf(project.repository.dir);
    const steady = (text: string): string =>
      text
        .replaceAll(packageVersion(), "<version>")
        .replaceAll(hash, "<commit>")
        .replaceAll(hash.slice(0, 7), "<commit>");
    return { code, stdout: steady(stdout), stderr: steady(stderr) };
  } finally {
    project.repository.remove();
  }
}

const recorded = Schema.decodeUnknownSync(Recording)(JSON.parse(readFileSync(RECORDING, "utf8")));

// The named differences from the recording. Each is a change of a recorded answer, applied before
// the comparison, so that the recording itself is never edited.

/** The commands that can only succeed or be refused, and declare 2 alone. */
const REFUSED_ONLY = new Set([
  "oxlint prune",
  "tsconfig init",
  "tsconfig prune",
  "tsconfig raise",
  "knip init",
  "knip prune",
  "knip raise",
]);

/** An entry of the catalogue's `commands`, the only objects with both members. */
const Entry = Schema.Struct({
  name: Schema.Array(Schema.String),
  verdicts: Schema.Array(Schema.Number),
});

const refusedOnlyVerdicts = (_key: string, value: unknown): unknown =>
  Schema.is(Entry)(value) && REFUSED_ONLY.has(value.name.join(" "))
    ? { ...value, verdicts: [2] }
    : value;

/** A catalogue's text, parsed through `reviver` and written as holdline writes it. */
const rewritten = (text: string, reviver?: (key: string, value: unknown) => unknown): string =>
  `${JSON.stringify(JSON.parse(text, reviver), null, 2)}\n`;

const CATALOGUE_CALL = "holdline --json-schema";

/** The label of each code a command can declare, and of 0. */
const EXIT_LABELS = {
  0: "done: nothing fails, or the file is written",
  1: "something fails",
  2: "refused: an input cannot be used",
} as const;

/** Each command's help, and the block it now has before its examples: 0 and the declared codes. */
const EXIT_BLOCKS = new Map(
  TOOLS.flatMap((tool) =>
    COMMANDS.map((command) => {
      const codes = REFUSED_ONLY.has(`${tool} ${command}`)
        ? ([0, 2] as const)
        : ([0, 1, 2] as const);
      const lines = codes.map((code) => `  ${code}  ${EXIT_LABELS[code]}`);
      return [nameOf([tool, command, "--help"]), ["Exit codes:", ...lines, "", ""].join("\n")];
    }),
  ),
);

/** The calls that give a lone `-` as the value of an option, spaced from it. */
const DASH_VALUE_CALLS = new Set([
  "holdline oxlint check --base -",
  "holdline oxlint raise --reason -",
]);

/** The copy read that `-` as an unknown option, then said the value is missing. The package says the
 *  value is missing first, then that the `-` is an argument too many. */
const dashAsArgument = (stderr: string): string =>
  stderr.replace(
    /^error: unknown option '-'\n(?<missing>.*\n)/u,
    "$<missing>error: too many arguments: -\n",
  );

/** What the call named `name` answers now: its recorded answer, with the named differences. */
function expectedOf(name: string): Ran | undefined {
  const answer = recorded[name];
  if (answer === undefined) {
    return answer;
  }
  if (name === CATALOGUE_CALL) {
    return { ...answer, stdout: rewritten(answer.stdout, refusedOnlyVerdicts) };
  }
  if (DASH_VALUE_CALLS.has(name)) {
    return { ...answer, stderr: dashAsArgument(answer.stderr) };
  }
  const block = EXIT_BLOCKS.get(name);
  return block === undefined
    ? answer
    : { ...answer, stdout: answer.stdout.replace(/^Examples:$/mu, `${block}$&`) };
}

const recordedCatalogue = recorded[CATALOGUE_CALL]?.stdout ?? "";

test("writing the recorded catalogue back changes nothing", () => {
  expect(rewritten(recordedCatalogue)).toBe(recordedCatalogue);
});

test("the recording holds every call of the list and no other", () => {
  const held = Object.keys(recorded);
  held.sort();
  const listed = CALLS.map((args) => nameOf(args));
  listed.sort();
  expect(held).toStrictEqual(listed);
});

describe("holdline answers what the copy answered", () => {
  test.each(CALLS.map((args) => ({ name: nameOf(args), args })))("$name", ({ name, args }) => {
    expect(answerOf(args)).toStrictEqual(expectedOf(name));
  });
});
