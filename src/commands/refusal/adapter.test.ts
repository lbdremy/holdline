import { Result, Schema } from "effect";
import { describe, expect, test } from "vitest";
import { refusalLabel, refusalMessage, refusalOverride } from "../contract/index.js";
import { firstRefusal } from "./adapter.js";
import { refusalMessage as renderedMessage, refusalPath } from "./render.js";

// A schema annotated through the library's door renders the annotated text in its refusal line.

// The refusal line of `input` under `schema`, path first: what a program prints for it.
function refusalLine<A, I>(schema: Schema.Codec<A, I>, input: unknown): string {
  const decoded = Schema.decodeUnknownResult(schema, { reportInput: true })(input);
  if (Result.isSuccess(decoded)) throw new Error(`expected a refusal of ${JSON.stringify(input)}`);
  const first = firstRefusal(decoded.failure);
  if (first === undefined) throw new Error(`no refusal for ${JSON.stringify(input)}`);
  const path = refusalPath(first.path, "bracketed");
  return path === "" ? renderedMessage(first) : `${path}: ${renderedMessage(first)}`;
}

const cases: ReadonlyArray<{
  readonly name: string;
  readonly line: () => string;
  readonly expected: string;
}> = [
  {
    name: "refusalMessage on a check, for that check's failure",
    line: () =>
      refusalLine(
        Schema.String.check(
          Schema.isPattern(
            /^[a-z]+$/,
            refusalMessage((actual) => `${JSON.stringify(actual)} is not a lowercase word`),
          ),
        ),
        "A1",
      ),
    expected: '"A1" is not a lowercase word',
  },
  {
    name: "refusalMessage on a node without checks, for a value of the wrong type",
    line: () =>
      refusalLine(
        Schema.Struct({
          enabled: Schema.Boolean.annotate(
            refusalMessage((actual) => `must be true or false, actual ${JSON.stringify(actual)}`),
          ),
        }),
        { enabled: "yes" },
      ),
    expected: 'enabled: must be true or false, actual "yes"',
  },
  {
    name: "refusalOverride, for any value refusal of the annotated node",
    line: () =>
      refusalLine(
        Schema.Struct({
          line: Schema.Int.check(Schema.isGreaterThan(0)).annotate(
            refusalOverride(
              (actual) => `must be a positive integer, actual ${JSON.stringify(actual)}`,
            ),
          ),
        }),
        { line: 0 },
      ),
    expected: "line: must be a positive integer, actual 0",
  },
  {
    name: "refusalLabel, naming a pattern check in place of its regular expression",
    line: () =>
      refusalLine(
        Schema.Struct({
          ids: Schema.Array(
            Schema.String.check(Schema.isPattern(/^F[1-9][0-9]*$/, refusalLabel("FindingId"))),
          ),
        }),
        { ids: ["F1", "X2"] },
      ),
    expected: 'ids[1]: Expected FindingId, actual "X2"',
  },
];

describe("a schema annotated with the refusal annotations", () => {
  test.each(cases)("renders $name", ({ line, expected }) => {
    expect(line()).toBe(expected);
  });
});
