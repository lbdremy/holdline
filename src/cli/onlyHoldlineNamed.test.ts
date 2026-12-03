// The command library under src/commands/ names no project but holdline: not in its code, its
// comments, its messages, its tests or its file names. This test sits outside the library, so the
// word it searches for is not in a file it searches.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";

const COMMANDS = fileURLToPath(new URL("../commands/", import.meta.url));

const OTHER_PROJECT = /phax/iu;

/** Every file under `root`, by its path from `root`, with `/` between folders. */
function filesUnder(root: string): readonly string[] {
  const paths: string[] = readdirSync(root, { recursive: true, encoding: "utf8" });
  return paths
    .filter((each) => statSync(path.join(root, each)).isFile())
    .map((each) => each.split(path.sep).join("/"));
}

/** The files under `root` whose path or content names the other project. */
function namingOtherProject(root: string): readonly string[] {
  return filesUnder(root).filter(
    (file) =>
      OTHER_PROJECT.test(file) || OTHER_PROJECT.test(readFileSync(path.join(root, file), "utf8")),
  );
}

describe("the command library", () => {
  test("is read whole: the walk reaches both doors and the conformance suite", () => {
    expect(filesUnder(COMMANDS)).toStrictEqual(
      expect.arrayContaining([
        "commander/index.ts",
        "contract/index.ts",
        "contract/conformance/cases.ts",
      ]),
    );
  });

  test("names no project but holdline", () => {
    expect(namingOtherProject(COMMANDS)).toStrictEqual([]);
  });
});
