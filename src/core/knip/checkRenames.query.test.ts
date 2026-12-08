// The `check` use case with the files git renamed since the base: the base's entries compared under
// their new path (a `files` entry's name too), what grew there naming the old one, and git failing
// to list them refusing.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import type { Renames } from "../baseline/index.js";
import { check } from "./index.js";

const COMMIT = "0123456789abcdef0123456789abcdef01234567";

type Held = readonly [file: string, type: string, name: string, reason: string];

const baselineOf = (entries: readonly Held[]): string =>
  holdline.write("knip-baseline", {
    entries: entries.map(([file, type, name, reason]) => ({ file, type, name, reason })),
  });

/** `check` with `base` committed at the base `main` and `working` in the working copy. */
function run(
  base: readonly Held[],
  working: readonly Held[],
  renames: Renames,
): ReturnType<typeof check> {
  return check({
    reports: [],
    stdin: () =>
      Effect.succeed({
        kind: "text",
        text: holdline.write("knip-report", {
          reported: ["exports", "files"],
          findings: working.map(([file, type, name]) => ({ file, type, name })),
          hints: [],
          hintsGiven: true,
          configLoadErrors: false,
        }),
      } as const),
    reportFile: () => Effect.die(new Error("no file is named")),
    baselineText: () => Effect.succeed(baselineOf(working)),
    base: "main",
    baselineAtBase: () =>
      Effect.succeed({ kind: "text", commit: COMMIT, text: baselineOf(base) } as const),
    renamesSince: () => Effect.succeed(renames),
  });
}

const RENAMED: Renames = { ok: true, renames: [{ from: "src/read.ts", to: "src/load.ts" }] };

describe("check follows the renames since the base", () => {
  test("a files entry and an exports entry moved with the file are not growth", () => {
    const { answer } = Effect.runSync(
      run(
        [
          ["src/read.ts", "files", "src/read.ts", "debt"],
          ["src/read.ts", "exports", "read", "kept"],
        ],
        [
          ["src/load.ts", "files", "src/load.ts", "debt"],
          ["src/load.ts", "exports", "read", "kept"],
        ],
        RENAMED,
      ),
    );
    expect(answer).toMatchObject({ ok: true, grown: [] });
  });

  test("names the old path on what grew under the new one", () => {
    const { answer } = Effect.runSync(
      run(
        [
          ["src/read.ts", "files", "src/read.ts", "debt"],
          ["src/read.ts", "exports", "read", "debt"],
        ],
        [
          ["src/load.ts", "files", "src/load.ts", "kept on purpose"],
          ["src/load.ts", "exports", "read", "debt"],
          ["src/load.ts", "exports", "write", "debt"],
        ],
        RENAMED,
      ),
    );
    expect(answer.grown).toStrictEqual([
      {
        file: "src/load.ts",
        type: "exports",
        name: "write",
        growth: "new-entry",
        renamedFrom: "src/read.ts",
      },
      {
        file: "src/load.ts",
        type: "files",
        name: "src/load.ts",
        growth: "debt-relabelled",
        renamedFrom: "src/read.ts",
      },
    ]);
  });

  test("a files entry whose name was not moved is new under the new path", () => {
    const { answer } = Effect.runSync(
      run(
        [["src/read.ts", "files", "src/read.ts", "debt"]],
        [["src/load.ts", "files", "src/read.ts", "debt"]],
        RENAMED,
      ),
    );
    expect(answer.grown).toMatchObject([{ file: "src/load.ts", growth: "new-entry" }]);
  });

  test("refuses as an unresolved base, naming it and git's message, when git cannot list them", () => {
    const { answer, write } = Effect.runSync(
      run([], [], { ok: false, message: "fatal: bad object" }),
    );
    expect(write).toBeNull();
    expect(answer).toMatchObject({ ok: false, refused: { reason: "base-unresolved" } });
    expect(answer.refused?.message).toContain("`main`");
    expect(answer.refused?.message).toContain("fatal: bad object");
    expect(answer.base).toBeUndefined();
  });
});
