// `--project` names a `.json` configuration under the folder holdline runs in, so that its baseline
// file, named after it, stays there too: every tsconfig command refuses a path without `.json`, one
// with a `..` segment and an absolute one as a bad call, exit 64, before it reads or writes anything.
import { describe, expect, test } from "vitest";
import { removedAfterEach, run } from "./testing/tsconfigCalls.js";
import { changedFiles, entry, filesOf, splitProject } from "./testing/tsconfigProject.js";

const kept = removedAfterEach();

/** Every tsconfig command, with the flags it otherwise needs. */
const CALLS: readonly (readonly [string, readonly string[]])[] = [
  ["check", ["--base", "HEAD"]],
  ["init", []],
  ["prune", ["--base", "HEAD"]],
  ["raise", []],
];

describe("holdline tsconfig refuses a --project path outside the rule", () => {
  test.each([
    { project: "tsconfig", message: "tsconfig names no .json file" },
    {
      project: "../x/tsconfig.json",
      message: "../x/tsconfig.json leaves the folder holdline runs in",
    },
    { project: "/abs/tsconfig.json", message: "/abs/tsconfig.json is absolute" },
  ])(
    "--project $project: 64 for every command, on stderr, writing nothing",
    ({ project, message }) => {
      const fixture = kept(
        splitProject({
          "tsconfig.json": { entries: [entry("skipLibCheck")] },
          "tsconfig.test.json": {},
        }),
      );
      fixture.commit();
      const before = filesOf(fixture);
      for (const [command, args] of CALLS) {
        const ran = run(fixture, command, { config: project, args });
        expect([command, ran.code, ran.stdout]).toStrictEqual([command, 64, ""]);
        expect(ran.stderr).toContain(`--project: ${message}`);
      }
      expect(changedFiles(before, filesOf(fixture))).toStrictEqual([]);
    },
  );
});
