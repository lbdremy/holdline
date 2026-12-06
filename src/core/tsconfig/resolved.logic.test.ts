// The resolved configuration on stdin: each kind of input that is none refused with its own reason,
// one whose field moved named by its path and the tsc releases accepted, and any input answered,
// never a crash.
import { readFileSync } from "node:fs";
import path from "node:path";
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { readResolved } from "./resolved.logic.js";

const PIPE = "pipe `tsc --showConfig -p tsconfig.json` into `holdline tsconfig check`";

const RECORDED = readFileSync(
  path.join(import.meta.dirname, "../../contracts/testing/tsconfigResolved/7.0.2/holdlineOwn.json"),
  "utf8",
);

/** The tsc error text a configuration that does not parse gives. */
const TSC_ERROR = "tsconfig.json(1,2): error TS1005: '}' expected.\n";

const OXLINT_REPORT = '{"diagnostics":[],"number_of_files":1,"number_of_rules":96}';

/** What stdin holds: the text piped in, or `null` for a terminal. */
type Piped = string | null;

/** The options `piped` is read into; none when it is refused. */
function flagsOf(piped: Piped): ReadonlyMap<string, boolean> {
  const read = readResolved(piped, PIPE);
  return read.ok ? read.flags : new Map();
}

/** `ok`, or the reason `piped` is refused with. */
function outcomeOf(piped: Piped): string {
  const read = readResolved(piped, PIPE);
  return read.ok ? "ok" : read.refusal.reason;
}

/** The sentence `piped` is refused with; empty when it is read. */
function messageOf(piped: Piped): string {
  const read = readResolved(piped, PIPE);
  return read.ok ? "" : read.refusal.message;
}

describe("readResolved", () => {
  test("reads every boolean option the recorded configuration sets, and no other", () => {
    expect(outcomeOf(RECORDED)).toBe("ok");
    const flags = flagsOf(RECORDED);
    expect(flags.get("skipLibCheck")).toBe(true);
    expect(flags.get("esModuleInterop")).toBe(true);
    expect(flags.has("module")).toBe(false);
    expect(flags.has("erasableSyntaxOnly")).toBe(false);
  });

  test.each([
    { name: "a terminal", piped: null, reason: "stdin-terminal" },
    { name: "empty stdin", piped: "", reason: "stdin-empty" },
    { name: "only whitespace", piped: " \n\t", reason: "stdin-empty" },
    { name: "{oops", piped: "{oops", reason: "not-json" },
    { name: "tsc's error text", piped: TSC_ERROR, reason: "not-json" },
    { name: "an Oxlint report", piped: OXLINT_REPORT, reason: "not-resolved-config" },
    { name: "an array", piped: "[]", reason: "not-resolved-config" },
    { name: "a number", piped: "1", reason: "not-resolved-config" },
  ])("refuses $name as $reason, naming the pipe", ({ piped, reason }) => {
    expect(outcomeOf(piped)).toBe(reason);
    expect(messageOf(piped)).toContain(PIPE);
  });

  test("says what is empty for empty stdin", () => {
    expect(readResolved("", PIPE)).toStrictEqual({
      ok: false,
      refusal: { reason: "stdin-empty", message: `no configuration on stdin: ${PIPE}` },
    });
  });

  test.each([
    {
      name: "a strict that is a string",
      piped: RECORDED.replace('"strict": true', '"strict": "yes"'),
      path: "compilerOptions.strict",
    },
    {
      name: "no compilerOptions",
      piped: JSON.stringify({ files: ["./src/index.ts"] }),
      path: "compilerOptions",
    },
    {
      name: "compilerOptions that is a list",
      piped: JSON.stringify({ compilerOptions: [] }),
      path: "compilerOptions",
    },
  ])("refuses $name as resolved-invalid, naming $path and tsc 7.0.2", ({ piped, path: at }) => {
    expect(outcomeOf(piped)).toBe("resolved-invalid");
    const message = messageOf(piped);
    expect(message).toContain(`\`${at}\``);
    expect(message).toContain("tsc 7.0.2");
  });

  test("answers any JSON or text with a configuration or a typed refusal, never a crash", () => {
    const outcomes = new Set([
      "ok",
      "stdin-empty",
      "not-json",
      "not-resolved-config",
      "resolved-invalid",
    ]);
    const anyInput = fc.oneof(
      fc.string(),
      fc.json(),
      fc.jsonValue().map((value) => JSON.stringify({ compilerOptions: value })),
      fc
        .dictionary(fc.string(), fc.jsonValue())
        .map((options) => JSON.stringify({ compilerOptions: options })),
    );
    fc.assert(
      fc.property(anyInput, (piped) => {
        expect(outcomes.has(outcomeOf(piped))).toBe(true);
      }),
      { seed: 20_261_206, numRuns: 500 },
    );
  });
});
