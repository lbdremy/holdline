// The baseline as the Knip commands read it: its refusals, its size and the uncovered-type guard.
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import { entriesOf, sizeOf, uncovered } from "./baseline.logic.js";
import type { KnipEntry } from "./baseline.logic.js";

type Place = readonly [file: string, type: string, name: string];

const entry = ([file, type, name]: Place, reason = "debt"): KnipEntry => ({
  file,
  type,
  name,
  reason,
});

const URL = holdline.parse["knip-baseline"].url;

describe("entriesOf", () => {
  test("reads the entries of a baseline", () => {
    const entries = [entry(["a.ts", "exports", "x"])];
    expect(entriesOf(holdline.write("knip-baseline", { entries }), "b.json")).toStrictEqual({
      ok: true,
      entries,
    });
  });

  test.each([
    { label: "not JSON", text: "{oops", says: "not-json" },
    {
      label: "a newer release",
      text: JSON.stringify({
        $schema: "https://unpkg.com/@lbdremy/holdline@0.5.0/json/knip-baseline.schema.json",
        entries: [],
      }),
      says: "Upgrade holdline",
    },
    {
      label: "a number for a name",
      text: JSON.stringify({
        $schema: URL,
        entries: [entry(["a.ts", "exports", "x"]), { ...entry(["a.ts", "exports", "y"]), name: 3 }],
      }),
      says: "entries[1].name",
    },
  ])("refuses $label as unreadable, saying $says", ({ text, says }) => {
    const read = entriesOf(text, "b.json");
    expect(read.ok).toBe(false);
    expect(JSON.stringify(read)).toContain("baseline-unreadable");
    expect(JSON.stringify(read)).toContain(says);
  });

  test("asks once to upgrade holdline for a baseline a newer release wrote", () => {
    const text = JSON.stringify({
      $schema: "https://unpkg.com/@lbdremy/holdline@0.5.0/json/knip-baseline.schema.json",
      entries: [],
    });
    expect(entriesOf(text, "b.json")).toStrictEqual({
      ok: false,
      refusal: {
        reason: "baseline-unreadable",
        message:
          "b.json cannot be read (newer-release): knip-baseline is stamped 0.5.0; this holdline reads knip-baseline up to 0.1.0. Upgrade holdline.",
      },
    });
  });

  test("refuses two entries for one file, type and name, naming them", () => {
    const entries = [entry(["a.ts", "exports", "x"]), entry(["a.ts", "exports", "x"], "again")];
    const read = entriesOf(holdline.write("knip-baseline", { entries }), "b.json");
    expect(read.ok).toBe(false);
    expect(JSON.stringify(read)).toContain("duplicate-entries");
    expect(JSON.stringify(read)).toContain("a.ts exports x");
  });
});

describe("sizeOf", () => {
  test("counts the entries and those with the reason debt", () => {
    expect(sizeOf([entry(["a", "t", "n"]), entry(["b", "t", "n"], "why")])).toStrictEqual({
      entries: 2,
      debt: 1,
    });
  });
});

describe("uncovered", () => {
  test("is null when every type is reported", () => {
    expect(uncovered([entry(["a", "exports", "n"])], ["exports"], "b.json")).toBeNull();
  });

  test("names each uncovered type with its number of entries", () => {
    const refusal = uncovered(
      [
        entry(["a", "devDependencies", "x"]),
        entry(["b", "devDependencies", "y"]),
        entry(["c", "types", "z"]),
      ],
      ["exports"],
      "knip-baseline.json",
    );
    expect(refusal).toStrictEqual({
      reason: "uncovered-type",
      message:
        "knip-baseline.json holds 2 devDependencies entries, and no report given reports devDependencies. knip-baseline.json holds 1 types entry, and no report given reports types. Give the default run's report too.",
    });
  });
});
