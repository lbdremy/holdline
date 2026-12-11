// The raising of a baseline to the found counts, and what a raise does to the working copy, on
// plain values.
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { initialReason, raiseCounted, workingCopyOf } from "./index.js";
import type { Entry, Found, WorkingCopy } from "./index.js";

type Kind = "diagnostic" | "line";

const found = (file: string, count: number, reasons: readonly string[] = []): Found<Kind> => ({
  file,
  rule: "r",
  kind: "diagnostic",
  count,
  reasons,
});

const entry = (file: string, count: number, reason = "debt"): Entry<Kind> => ({
  file,
  rule: "r",
  kind: "diagnostic",
  count,
  reason,
});

const change = (file: string, baseline: number, had: number): object => ({
  file,
  rule: "r",
  kind: "diagnostic",
  baseline,
  found: had,
});

const keyOf = (item: { readonly file: string; readonly kind: Kind }): string =>
  `${item.file} ${item.kind}`;

describe("raiseCounted", () => {
  test("adds a missing key with init's reason, raises a lower count, names a gone entry", () => {
    const had = [found("a", 3), found("b", 2, ["why", "also"]), found("c", 1), found("e", 0)];
    expect(
      raiseCounted(had, [entry("a", 1, "kept"), entry("d", 2, "gone")], initialReason),
    ).toStrictEqual({
      entries: [
        entry("a", 3, "kept"),
        entry("b", 2, "why; also"),
        entry("c", 1, "debt"),
        entry("d", 2, "gone"),
      ],
      added: [change("b", 0, 2), change("c", 0, 1)],
      raised: [change("a", 1, 3)],
      gone: [change("d", 2, 0)],
    });
  });

  test("gives every added entry the reason given, and leaves a raised one's", () => {
    const { entries } = raiseCounted(
      [found("a", 2, ["own"]), found("b", 1, ["own"])],
      [entry("a", 1, "kept")],
      () => "given",
    );
    expect(entries).toStrictEqual([entry("a", 2, "kept"), entry("b", 1, "given")]);
  });

  test("leaves an entry found fewer times, but not 0, as it is: neither raised nor gone", () => {
    expect(raiseCounted([found("a", 1)], [entry("a", 3, "why")], initialReason)).toStrictEqual({
      entries: [entry("a", 3, "why")],
      added: [],
      raised: [],
      gone: [],
    });
  });

  test("keeps every entry with its reason, lowers none, and leaves no found count past its entry", () => {
    const key = {
      file: fc.constantFrom("a", "b", "c", "d"),
      rule: fc.constant("r"),
      kind: fc.constantFrom<Kind>("diagnostic", "line"),
    };
    const entries = fc.uniqueArray(
      fc.record({ ...key, count: fc.integer({ min: 1, max: 5 }), reason: fc.string() }),
      { selector: keyOf },
    );
    const had = fc.uniqueArray(
      fc.record({
        ...key,
        count: fc.integer({ min: 0, max: 5 }),
        reasons: fc.array(fc.string(), { maxLength: 2 }),
      }),
      { selector: keyOf },
    );
    fc.assert(
      fc.property(had, entries, (counts, head) => {
        const raised = raiseCounted(counts, head, initialReason);
        const result = new Map(raised.entries.map((item) => [keyOf(item), item]));
        for (const before of head) {
          const after = result.get(keyOf(before));
          expect(after?.reason).toBe(before.reason);
          expect(after?.count).toBeGreaterThanOrEqual(before.count);
        }
        for (const item of counts.filter(({ count }) => count > 0)) {
          // NaN, so a failure, when a count above 0 has no entry.
          expect(item.count).toBeLessThanOrEqual(Number(result.get(keyOf(item))?.count));
        }
        for (const gone of raised.gone) {
          expect(result.has(keyOf(gone))).toBe(true);
        }
      }),
      { seed: 20_261_211 },
    );
  });
});

describe("workingCopyOf", () => {
  const text = (item: Entry<Kind>): string => JSON.stringify(item);
  const head = [entry("a", 1), entry("b", 1, "why")];
  const headReordered = [entry("b", 1, "why"), entry("a", 1)];
  const raised = [entry("a", 2), entry("b", 1, "why"), entry("c", 1)];
  const raisedReordered = [entry("c", 1), entry("a", 2), entry("b", 1, "why")];

  test.each<{
    readonly copy: string;
    readonly working: readonly Entry<Kind>[] | null;
    readonly raise: readonly Entry<Kind>[];
    readonly is: WorkingCopy;
  }>([
    { copy: "absent or unreadable", working: null, raise: raised, is: "modified" },
    { copy: "HEAD's", working: head, raise: raised, is: "as-head" },
    { copy: "HEAD's, in another order", working: headReordered, raise: raised, is: "as-head" },
    { copy: "the raise", working: raised, raise: raised, is: "as-raised" },
    { copy: "the raise, reordered", working: raisedReordered, raise: raised, is: "as-raised" },
    { copy: "HEAD's, nothing past", working: head, raise: head, is: "as-raised" },
    {
      copy: "a reason edited",
      working: [entry("a", 1), entry("b", 1)],
      raise: raised,
      is: "modified",
    },
    {
      copy: "an entry repeated",
      working: [...head, entry("a", 1)],
      raise: raised,
      is: "modified",
    },
    { copy: "empty", working: [], raise: raised, is: "modified" },
  ])("$copy is $is", ({ working, raise, is }) => {
    expect(workingCopyOf({ working, head, raised: raise }, text)).toBe(is);
  });
});
