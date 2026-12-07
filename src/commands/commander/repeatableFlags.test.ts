// Gain carried for upstream (repeatable flags), on a sample program declared here: a flag whose
// field is a list of strings may be given any number of times.
import { Effect } from "effect";
import * as Schema from "effect/Schema";
import { describe, expect, test } from "vitest";
import { defineCommand, defineProgram, reject, strip, usageSpec } from "../contract/index.js";
import { call } from "./testing/memoryIo.js";

const AT_MOST_ONE_STDIN = "at most one --report can be - (standard input)";

const Flags = Schema.Struct({
  report: Schema.Array(Schema.String)
    .check(
      Schema.makeFilter((values) =>
        values.filter((value) => value === "-").length <= 1 ? undefined : AT_MOST_ONE_STDIN,
      ),
    )
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  quiet: Schema.optionalKey(Schema.Boolean),
});

/** What `run` received, for each call. */
const seen: Array<typeof Flags.Type> = [];

const check = defineCommand({
  name: "check",
  summary: "Check the reports.",
  input: { flags: reject(Flags) },
  output: strip(Schema.String),
  exits: {},
  run: ({ input }) =>
    Effect.sync(() => {
      seen.push(input.flags);
      return "ran";
    }),
  render: (text) => text,
});

const program = defineProgram({
  name: "sample",
  version: "1.0.0",
  exits: { refused: 64, defect: 70 },
  commands: [check],
});

const received = async (argv: ReadonlyArray<string>) => {
  seen.length = 0;
  const result = await call(program, { argv: ["check", ...argv] });
  return { result, flags: seen.at(-1) };
};

describe("a repeatable flag", () => {
  test.each([
    { given: [], expected: [] },
    { given: ["--report", "a"], expected: ["a"] },
    { given: ["--report", "a", "--report=b", "--report", "c"], expected: ["a", "b", "c"] },
    { given: ["--report=a", "--quiet", "--report", "b"], expected: ["a", "b"] },
    { given: ["--report", "-", "--report", "b"], expected: ["-", "b"] },
  ])("reaches run as $expected for $given", async ({ given, expected }) => {
    const { result, flags } = await received(given);
    expect(result.code).toBe(0);
    expect(flags?.report).toStrictEqual(expected);
  });

  test("refuses a call whose values fail the check, with 64 and the check's message", async () => {
    const { result, flags } = await received(["--report", "-", "--report", "a", "--report=-"]);
    expect(result.code).toBe(64);
    expect(flags).toBeUndefined();
    expect(result.err.join("")).toContain(AT_MOST_ONE_STDIN);
  });

  test("names the field of a refused call under --json", async () => {
    const { result } = await received(["--report", "-", "--report", "-", "--json"]);
    expect(result.code).toBe(64);
    const first = result.err.join("").split("\n").slice(0, 1).join("");
    expect(JSON.parse(first)).toMatchObject({
      kind: "refused",
      source: "flags",
      path: ["--report"],
      exit: 64,
    });
    expect(result.err.join("")).toContain(AT_MOST_ONE_STDIN);
  });

  test("refuses the flag given no value, as any valued flag", async () => {
    const { result } = await received(["--report"]);
    expect(result.code).toBe(64);
    expect(result.err.join("")).toContain("option '--report <report>' argument missing");
  });

  test("shows --report <report> in the command's help, with no default", async () => {
    const result = await call(program, { argv: ["check", "--help"] });
    expect(result.code).toBe(0);
    const line = result.out
      .join("")
      .split("\n")
      .find((each) => each.includes("--report"));
    expect(line?.trim()).toBe("--report <report>");
  });

  test("is written var=#true by the usage spec", () => {
    const line = usageSpec(program)
      .split("\n")
      .find((each) => each.includes("--report"));
    expect(line?.trim()).toBe('flag "--report <report>" var=#true');
    expect(usageSpec(program)).not.toContain('"--quiet" var=#true');
  });

  test("is a list of strings in the command's JSON Schema", async () => {
    const result = await call(program, { argv: ["check", "--json-schema"] });
    expect(result.code).toBe(0);
    const schema: unknown = JSON.parse(result.out.join(""));
    expect(JSON.stringify(schema)).toContain('"report":{"type":"array","items":{"type":"string"}');
  });
});
