import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { runner } from "../../commander/index.js";
import { conformance } from "./index.js";

// The ids that hold without a runner: what they check is the contract's own (`usageSpec`), so
// they hold against the stub too. conformanceContractOnly.test.ts, beside the contract, checks
// them, and that they are exactly the ids the stub holds.
const CONTRACT_ONLY: ReadonlySet<string> = new Set([
  "usage.complete-nodes",
  "usage.json-schema-listing",
  "usage.program-exits",
]);

// The suite is asynchronous since `written.record` hashes with WebCrypto.
const report = await Effect.runPromise(conformance(runner));

const runnerCases = report.cases.filter((entry) => !CONTRACT_ONLY.has(entry.id));

describe("Commander's runner holds every conformance case", () => {
  // A case that does not hold says why: its `why` is part of what the test compares.
  test.each(runnerCases)("$id", (entry) => {
    expect({ held: entry.held, why: entry.why }).toStrictEqual({ held: true, why: undefined });
  });
});
