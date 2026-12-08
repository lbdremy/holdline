// The `check` use case with the files git renamed since the base: the base's entries compared under
// their new path, what grew there naming the old one, and git failing to list them refusing.
import { Effect } from "effect";
import { beforeEach, describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import type { Renames } from "../baseline/index.js";
import { check } from "./index.js";

type Entry = Parameters<typeof holdline.write<"oxlint-baseline">>[1]["entries"][number];

const COMMIT = "0123456789abcdef0123456789abcdef01234567";

const entry = (file: string, count: number, reason = "debt"): Entry => ({
  file,
  rule: "no-await-in-loop",
  kind: "diagnostic",
  count,
  reason,
});

const baselineOf = (...entries: readonly Entry[]): string =>
  holdline.write("oxlint-baseline", { entries });

/** The commits `renamesSince` was asked about, since the test began. */
const asked: string[] = [];

beforeEach(() => {
  asked.length = 0;
});

/** `check` with `base` committed at the base `main` and `working` in the working copy. */
function run(
  base: readonly Entry[],
  working: readonly Entry[],
  renames: Renames,
): ReturnType<typeof check> {
  return check({
    stdin: () =>
      Effect.succeed({
        kind: "text",
        text: JSON.stringify({ diagnostics: [], number_of_files: 1 }),
      } as const),
    listed: () => Effect.succeed({ ok: true as const, files: ["src/a.ts"] }),
    baselineText: () => Effect.succeed(baselineOf(...working)),
    base: "main",
    baselineAtBase: () =>
      Effect.succeed({ kind: "text", commit: COMMIT, text: baselineOf(...base) } as const),
    renamesSince: (commit) =>
      Effect.sync(() => {
        asked.push(commit);
        return renames;
      }),
    comments: () => Effect.succeed([]),
  });
}

const RENAMED: Renames = { ok: true, renames: [{ from: "src/read.ts", to: "src/load.ts" }] };

describe("check follows the renames since the base", () => {
  test("compares the entries under the new path with the base's under the old one", () => {
    const { answer } = Effect.runSync(
      run([entry("src/read.ts", 2)], [entry("src/load.ts", 2)], RENAMED),
    );
    expect(answer.grown).toStrictEqual([]);
  });

  test("names the old path on what grew under the new one", () => {
    const { answer } = Effect.runSync(
      run(
        [entry("src/read.ts", 2), entry("src/kept.ts", 1, "x")],
        [entry("src/load.ts", 3), entry("src/kept.ts", 2, "x")],
        RENAMED,
      ),
    );
    expect(answer.grown).toStrictEqual([
      {
        file: "src/kept.ts",
        rule: "no-await-in-loop",
        kind: "diagnostic",
        growth: "higher-count",
        base: 1,
        count: 2,
      },
      {
        file: "src/load.ts",
        rule: "no-await-in-loop",
        kind: "diagnostic",
        growth: "higher-count",
        base: 2,
        count: 3,
        renamedFrom: "src/read.ts",
      },
    ]);
  });

  test("an entry left under the old path is new there, with no old path to name", () => {
    const { answer } = Effect.runSync(
      run([entry("src/read.ts", 2)], [entry("src/read.ts", 2), entry("src/load.ts", 2)], RENAMED),
    );
    expect(answer.grown).toMatchObject([{ file: "src/read.ts", growth: "new-entry" }]);
    expect(answer.grown?.[0]).not.toHaveProperty("renamedFrom");
  });

  test("asks git for the renames since the base's commit", () => {
    Effect.runSync(run([], [], RENAMED));
    expect(asked).toStrictEqual([COMMIT]);
  });

  test("refuses as an unresolved base, naming it and git's message, when git cannot list them", () => {
    const { answer, write } = Effect.runSync(
      run([], [], { ok: false, message: "fatal: bad object" }),
    );
    expect(write).toBeNull();
    expect(answer).toMatchObject({
      ok: false,
      refused: { reason: "base-unresolved" },
    });
    expect(answer.refused?.message).toContain("`main`");
    expect(answer.refused?.message).toContain("fatal: bad object");
    expect(answer.base).toBeUndefined();
  });
});
