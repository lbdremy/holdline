// The comparison of the reports' findings with the baseline's entries.
import { describe, expect, test } from "vitest";
import type { KnipEntry } from "./baseline.logic.js";
import { compare } from "./compare.logic.js";

type Place = readonly [file: string, type: string, name: string];

const entry = ([file, type, name]: Place, reason = "debt"): KnipEntry => ({
  file,
  type,
  name,
  reason,
});
const found = ([file, type, name]: Place): Omit<KnipEntry, "reason"> => ({ file, type, name });

describe("compare", () => {
  test("lists findings no entry holds, ordered by code point", () => {
    const { past } = compare(
      {
        reported: ["exports"],
        findings: [found(["b.ts", "exports", "x"]), found(["B.ts", "exports", "x"])],
      },
      [],
    );
    expect(past).toStrictEqual([found(["B.ts", "exports", "x"]), found(["b.ts", "exports", "x"])]);
  });

  test("lists entries of a reported type no finding matches, and only those", () => {
    const { stale } = compare({ reported: ["exports"], findings: [] }, [
      entry(["a.ts", "exports", "x"], "kept for tests"),
      entry(["package.json", "devDependencies", "vitest"]),
    ]);
    expect(stale).toStrictEqual([entry(["a.ts", "exports", "x"], "kept for tests")]);
  });

  test("lists entries whose reason is blank", () => {
    const { unreasoned } = compare(
      { reported: ["exports"], findings: [found(["a.ts", "exports", "x"])] },
      [entry(["a.ts", "exports", "x"], "  ")],
    );
    expect(unreasoned).toStrictEqual([entry(["a.ts", "exports", "x"], "  ")]);
  });

  test("names a finding by file, type and name", () => {
    const { past, stale } = compare(
      { reported: ["exports", "types"], findings: [found(["a.ts", "types", "x"])] },
      [entry(["a.ts", "exports", "x"])],
    );
    expect(past).toHaveLength(1);
    expect(stale).toHaveLength(1);
  });
});
