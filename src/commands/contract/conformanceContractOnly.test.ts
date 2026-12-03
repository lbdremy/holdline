import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { runner } from "../commander/index.js";
import { conformance } from "./conformance/index.js";

// The conformance cases that need no runner (the contract's own usage spec). The acceptance
// test conformance.test.ts skips the same ids, which it wrote against the stub runner the port
// replaced; they are checked here against the runner.
const CONTRACT_ONLY: ReadonlyArray<string> = [
  "usage.complete-nodes",
  "usage.json-schema-listing",
  "usage.program-exits",
];

const report = await Effect.runPromise(conformance(runner));

/** The case's id, whether it held and why not; `held` is `undefined` when no case has the id. */
const verdictOf = (id: string) => {
  const entry = report.cases.find((each) => each.id === id);
  return { id, held: entry?.held, why: entry?.why };
};

describe("the conformance cases that hold on the contract alone", () => {
  test.each(CONTRACT_ONLY)("%s holds", (id) => {
    expect(verdictOf(id)).toStrictEqual({ id, held: true, why: undefined });
  });
});
