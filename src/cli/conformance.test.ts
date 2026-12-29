// The conformance suite of @lbdremy/command-contract, run on its Commander runner, the one holdline's
// program is run with once it moves to the package, on the versions of effect and commander that
// holdline installs.
import { runner } from "@lbdremy/command-contract/commander";
import { conformance } from "@lbdremy/command-contract/conformance";
import { Effect } from "effect";
import { describe, expect, test } from "vitest";

// The suite is asynchronous: one of its cases hashes with WebCrypto.
const report = await Effect.runPromise(conformance(runner));

describe("the package's runner holds every conformance case", () => {
  test("the suite has cases", () => {
    expect(report.cases.length).toBeGreaterThan(0);
  });

  // A case that does not hold says why: its `why` is part of what the test compares.
  test.each(report.cases)("$id", (entry) => {
    expect({ held: entry.held, why: entry.why }).toStrictEqual({ held: true, why: undefined });
  });
});

test("a runner that does nothing leaves cases not held, each with its reason", async () => {
  const idle = await Effect.runPromise(conformance({ run: () => Effect.succeed(0) }));
  const notHeld = idle.cases.filter((entry) => !entry.held);
  expect(notHeld.length).toBeGreaterThan(0);
  const reasons = notHeld.map((entry) => entry.why);
  expect(reasons).not.toContain(undefined);
  expect(reasons).not.toContain("");
});
