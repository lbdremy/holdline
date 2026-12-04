// A baseline's entries, whatever the tool: counts per file, rule and kind, their order, and the
// first baseline drawn from them.
import { describe, expect, test } from "vitest";
import { DEBT, foundCounts, initialEntries } from "./index.js";
import type { Occurrence } from "./index.js";

/** An occurrence at `place`, its file, rule and kind separated by spaces. */
function occurrence(place: string, reason = ""): Occurrence<string> {
  const [file = "", rule = "", kind = ""] = place.split(" ");
  return { file, rule, kind, reason };
}

describe("foundCounts", () => {
  test("counts the occurrences per file, rule and kind", () => {
    expect(
      foundCounts([
        occurrence("a.ts r line"),
        occurrence("a.ts r line"),
        occurrence("a.ts r file"),
        occurrence("b.ts r line"),
      ]),
    ).toStrictEqual([
      { file: "a.ts", rule: "r", kind: "file", count: 1, reasons: [] },
      { file: "a.ts", rule: "r", kind: "line", count: 2, reasons: [] },
      { file: "b.ts", rule: "r", kind: "line", count: 1, reasons: [] },
    ]);
  });

  test("keeps each reason given once, in the order met", () => {
    expect(
      foundCounts([
        occurrence("a.ts r line", "second"),
        occurrence("a.ts r line"),
        occurrence("a.ts r line", "first"),
        occurrence("a.ts r line", "second"),
      ]),
    ).toMatchObject([{ count: 4, reasons: ["second", "first"] }]);
  });

  test("orders by file, then rule, then kind, as plain strings", () => {
    const counts = foundCounts([
      occurrence("src/b.ts a line"),
      occurrence("src/a.ts b diagnostic"),
      occurrence("src/a.ts B line"),
      occurrence("src/a.ts a line"),
      occurrence("src/a.ts a file"),
      occurrence("src/A.ts a line"),
    ]);
    expect(counts.map(({ file, rule, kind }) => `${file} ${rule} ${kind}`)).toStrictEqual([
      "src/A.ts a line",
      "src/a.ts B line",
      "src/a.ts a file",
      "src/a.ts a line",
      "src/a.ts b diagnostic",
      "src/b.ts a line",
    ]);
  });

  test("counts nothing in no occurrence", () => {
    expect(foundCounts([])).toStrictEqual([]);
  });
});

describe("initialEntries", () => {
  test("gives each count its entry, with the reason debt when the code gives none", () => {
    expect(
      initialEntries([
        { file: "a.ts", rule: "r", kind: "line", count: 2, reasons: [] },
        { file: "a.ts", rule: "s", kind: "line", count: 1, reasons: ["kept on purpose"] },
        { file: "a.ts", rule: "t", kind: "line", count: 1, reasons: ["one", "two"] },
      ]),
    ).toStrictEqual([
      { file: "a.ts", rule: "r", kind: "line", count: 2, reason: DEBT },
      { file: "a.ts", rule: "s", kind: "line", count: 1, reason: "kept on purpose" },
      { file: "a.ts", rule: "t", kind: "line", count: 1, reason: "one; two" },
    ]);
  });

  test("leaves out a count of 0, and orders the entries", () => {
    expect(
      initialEntries([
        { file: "b.ts", rule: "r", kind: "line", count: 1, reasons: [] },
        { file: "a.ts", rule: "r", kind: "line", count: 0, reasons: [] },
        { file: "a.ts", rule: "r", kind: "file", count: 3, reasons: [] },
      ]),
    ).toStrictEqual([
      { file: "a.ts", rule: "r", kind: "file", count: 3, reason: DEBT },
      { file: "b.ts", rule: "r", kind: "line", count: 1, reason: DEBT },
    ]);
  });

  test("names debt `debt`", () => {
    expect(DEBT).toBe("debt");
  });
});
