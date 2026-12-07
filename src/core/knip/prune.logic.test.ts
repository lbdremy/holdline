// `pruned`: the base's entries HEAD also holds, with the base's reasons, without the stale ones;
// it never adds an entry.
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { keyOf } from "./baseline.logic.js";
import type { KnipEntry } from "./baseline.logic.js";
import { pruned } from "./prune.logic.js";

const entry = (file: string, reason = "debt", type = "exports"): KnipEntry => ({
  file,
  type,
  name: "x",
  reason,
});

const finding = (file: string, type = "exports"): { file: string; type: string; name: string } => ({
  file,
  type,
  name: "x",
});

const REPORTED = ["exports", "files"];

describe("pruned", () => {
  test("drops the stale entries, keeps the others with the base's reasons, ordered", () => {
    const base = [entry("c.ts", "why"), entry("b.ts"), entry("a.ts", "other")];
    expect(
      pruned(base, base, { reported: REPORTED, findings: [finding("c.ts"), finding("a.ts")] }),
    ).toStrictEqual({
      entries: [entry("a.ts", "other"), entry("c.ts", "why")],
      dropped: [entry("b.ts")],
    });
  });

  test("keeps the base's reason where HEAD's differs, and drops what HEAD lacks", () => {
    const base = [entry("a.ts", "base"), entry("b.ts")];
    const head = [entry("a.ts", "head")];
    expect(
      pruned(base, head, { reported: REPORTED, findings: [finding("a.ts"), finding("b.ts")] }),
    ).toStrictEqual({ entries: [entry("a.ts", "base")], dropped: [] });
  });

  test("keeps an entry of a type no report reports", () => {
    const base = [entry("a.ts", "debt", "devDependencies")];
    expect(pruned(base, base, { reported: REPORTED, findings: [] })).toStrictEqual({
      entries: base,
      dropped: [],
    });
  });

  test("never holds an entry absent from the base or HEAD, nor a stale one", () => {
    const place = {
      file: fc.constantFrom("a", "b", "c", "d"),
      type: fc.constantFrom("exports", "files"),
      name: fc.constant("x"),
    };
    const entries = fc.uniqueArray(fc.record({ ...place, reason: fc.string() }), {
      selector: keyOf,
    });
    const findings = fc.array(fc.record(place));
    fc.assert(
      fc.property(entries, entries, findings, (base, head, found) => {
        const result = pruned(base, head, { reported: REPORTED, findings: found });
        const inBase = new Set(base.map((item) => keyOf(item)));
        const inHead = new Set(head.map((item) => keyOf(item)));
        const inFound = new Set(found.map((item) => keyOf(item)));
        for (const kept of result.entries) {
          expect(inBase.has(keyOf(kept))).toBe(true);
          expect(inHead.has(keyOf(kept))).toBe(true);
          expect(inFound.has(keyOf(kept))).toBe(true);
        }
        for (const gone of result.dropped) {
          expect(inFound.has(keyOf(gone))).toBe(false);
        }
      }),
      { seed: 20_261_207, numRuns: 100 },
    );
  });
});
