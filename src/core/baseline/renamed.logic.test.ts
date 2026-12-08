// The base's entries re-keyed through the files git renamed, and the old path of a renamed one.
import { describe, expect, test } from "vitest";
import { movedTo } from "../knip/baseline.logic.js";
import { rekeyed, withRenamedFrom } from "./renamed.logic.js";

const RENAMES = [
  { from: "src/read.ts", to: "src/load.ts" },
  { from: "a.ts", to: "b.ts" },
];

describe("rekeyed", () => {
  test("moves an entry of a renamed file to its new path, and leaves the others as they were", () => {
    const entries = [
      { file: "src/read.ts", rule: "no-console", count: 2 },
      { file: "src/other.ts", rule: "no-console", count: 1 },
      { file: "a.ts", rule: "no-alert", count: 3 },
    ];
    expect(rekeyed(entries, RENAMES, (entry, file) => ({ ...entry, file }))).toStrictEqual([
      { file: "src/load.ts", rule: "no-console", count: 2 },
      { file: "src/other.ts", rule: "no-console", count: 1 },
      { file: "b.ts", rule: "no-alert", count: 3 },
    ]);
  });

  test("keeps the order and leaves the entries alone with no rename", () => {
    const entries = [{ file: "z.ts" }, { file: "a.ts" }];
    expect(rekeyed(entries, [], (entry) => entry)).toStrictEqual(entries);
  });

  test("moves a Knip files entry's file and name, and only its file for another type", () => {
    const entries = [
      { file: "src/read.ts", type: "files", name: "src/read.ts", reason: "debt" },
      { file: "src/read.ts", type: "exports", name: "read", reason: "kept" },
      { file: "src/read.ts", type: "files", name: "other", reason: "debt" },
    ];
    expect(rekeyed(entries, RENAMES, movedTo)).toStrictEqual([
      { file: "src/load.ts", type: "files", name: "src/load.ts", reason: "debt" },
      { file: "src/load.ts", type: "exports", name: "read", reason: "kept" },
      { file: "src/load.ts", type: "files", name: "other", reason: "debt" },
    ]);
  });
});

describe("withRenamedFrom", () => {
  test("adds the old path to an item of a renamed file, and gives any other back as it is", () => {
    expect(withRenamedFrom({ file: "src/load.ts", n: 1 }, RENAMES)).toStrictEqual({
      file: "src/load.ts",
      n: 1,
      renamedFrom: "src/read.ts",
    });
    expect(withRenamedFrom({ file: "src/read.ts", n: 1 }, RENAMES)).toStrictEqual({
      file: "src/read.ts",
      n: 1,
    });
  });
});

describe("withRenamedFrom, against the renames", () => {
  test("names the old path of the renamed file only, and nothing with no rename", () => {
    expect(withRenamedFrom({ file: "src/load.ts" }, RENAMES)).toStrictEqual({
      file: "src/load.ts",
      renamedFrom: "src/read.ts",
    });
    expect(withRenamedFrom({ file: "src/other.ts" }, RENAMES)).toStrictEqual({
      file: "src/other.ts",
    });
    expect(withRenamedFrom({ file: "b.ts" }, [])).toStrictEqual({ file: "b.ts" });
  });
});
