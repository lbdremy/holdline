// What holdline answered while it ran on its copy of the command library: the exit code, stdout and
// stderr of each call below, recorded in testing/keptAnswers.json.fixture before any import changed,
// so that the move to @lbdremy/command-contract is compared with it byte for byte. The recording is
// never regenerated. Both files go when the copy is deleted.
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

test("the recording holds every call of the list and no other", () => {
  const held = Object.keys(recorded);
  held.sort();
  const listed = CALLS.map((args) => nameOf(args));
  listed.sort();
  expect(held).toStrictEqual(listed);
});

describe("holdline answers what the copy answered", () => {
  test.each(CALLS.map((args) => ({ name: nameOf(args), args })))("$name", ({ name, args }) => {
    expect(answerOf(args)).toStrictEqual(recorded[name]);
  });
});
