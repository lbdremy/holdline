// No text makes a parse function throw (spec §5.6): over arbitrary strings, arbitrary JSON, objects
// with any `$schema` and input nested deeper than any stack, `parseDocument` and each format's parse
// function, of the fixture registry and of the door, answer a value; every failure names one of
// the six kinds and a non-empty message. And a file written in a current shape reads back as the
// value written.
import { isDeepStrictEqual } from "node:util";
import { Result, Schema } from "effect";
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { checkProperty, propertyTimeout } from "../commands/testing/property/harness.js";
import { failureKinds } from "./failure.js";
import * as door from "./index.js";
import { stampUrl } from "./stamp.js";
import { fixtures } from "./testing/fixtureFormats.js";

const parsers: readonly ((text: string) => unknown)[] = [
  fixtures.parseDocument,
  fixtures.parse["fixture-renamed"],
  fixtures.parse["fixture-added"],
  fixtures.parse["fixture-report"],
  door.parseDocument,
  ...Object.values<(text: string) => unknown>(door.parse),
];

/** A parse function's answer: a value, or a failure of one of the six kinds with a message. */
const Answer = Schema.Union([
  Schema.Struct({ ok: Schema.Literal(true) }),
  Schema.Struct({
    ok: Schema.Literal(false),
    failure: Schema.Struct({ kind: Schema.Literals(failureKinds), message: Schema.NonEmptyString }),
  }),
]);

const isAnswer = (value: unknown): boolean =>
  Result.isSuccess(Schema.decodeUnknownResult(Answer)(value));

/** Every parse function answers `text` with a value, and never throws. */
const everyParserAnswers = (text: string): boolean =>
  parsers.every((parse) => isAnswer(parse(text)));

const formatNames = ["fixture-renamed", "fixture-added", "fixture-report", "eslint-baseline", "x"];

const anyStamp = fc
  .tuple(fc.nat({ max: 12 }), fc.nat({ max: 12 }), fc.nat({ max: 12 }))
  .map((parts) => parts.join("."));

const anySchema = fc.oneof(
  fc
    .tuple(fc.constantFrom(...formatNames), anyStamp)
    .map(([format, stamp]) => stampUrl(format, stamp)),
  fc.string(),
  fc.jsonValue(),
);

const anyEntry = fc.record({
  file: fc.oneof(fc.string(), fc.integer()),
  path: fc.string(),
  count: fc.oneof(fc.integer(), fc.string()),
  reason: fc.string(),
  owner: fc.string(),
});

const stampedObject = fc
  .record(
    {
      $schema: anySchema,
      $comment: fc.oneof(fc.string(), fc.jsonValue()),
      entries: fc.oneof(fc.array(anyEntry, { maxLength: 3 }), fc.jsonValue()),
    },
    { requiredKeys: ["$schema"] },
  )
  .map((document) => JSON.stringify(document));

const DEPTH = 10_000;

const deeplyNested = [
  `${"[".repeat(DEPTH)}${"]".repeat(DEPTH)}`,
  `${'{"a":'.repeat(DEPTH)}1${"}".repeat(DEPTH)}`,
  `{"$schema":"${stampUrl("fixture-renamed", "0.3.0")}","entries":${"[".repeat(DEPTH)}${"]".repeat(DEPTH)}}`,
  `{"files":${"[".repeat(DEPTH)}${"]".repeat(DEPTH)}}`,
  `${"[".repeat(DEPTH * 100)}${"]".repeat(DEPTH * 100)}`,
  "[".repeat(DEPTH),
];

describe("every parse function answers every text with a value", () => {
  test(
    "arbitrary strings, binary garbage included",
    () => {
      const anyText = fc.oneof(fc.string(), fc.string({ unit: "binary" }));
      expect(() => {
        checkProperty(anyText, everyParserAnswers);
      }).not.toThrow();
    },
    propertyTimeout(),
  );

  test(
    "arbitrary JSON values",
    () => {
      expect(() => {
        checkProperty(fc.json(), everyParserAnswers);
      }).not.toThrow();
    },
    propertyTimeout(),
  );

  test(
    "objects with any $schema",
    () => {
      expect(() => {
        checkProperty(stampedObject, everyParserAnswers);
      }).not.toThrow();
    },
    propertyTimeout(),
  );

  test.each(deeplyNested.map((text) => [text.slice(0, 24), text]))(
    "input nested more than %s levels deep: %s…",
    (_head, text) => {
      expect(everyParserAnswers(text)).toBe(true);
    },
  );

  test("the empty text", () => {
    expect(everyParserAnswers("")).toBe(true);
  });
});

describe("a file written in a current shape reads back as the value written", () => {
  // Plain objects, as JSON.parse makes them: a null prototype would not compare equal.
  const plain = { noNullPrototype: true } as const;
  const entry = fc.record({ file: fc.string(), count: fc.integer(), reason: fc.string() }, plain);

  test(
    "parseDocument(write(value)) is the value, at the current stamp, not upgraded",
    () => {
      const anyValue = fc.record({ entries: fc.array(entry, { maxLength: 5 }) }, plain);
      expect(() => {
        checkProperty(anyValue, (value) =>
          isDeepStrictEqual(fixtures.parseDocument(fixtures.write("fixture-renamed", value)), {
            ok: true,
            format: "fixture-renamed",
            stamp: "0.3.0",
            upgradedFrom: null,
            value,
          }),
        );
      }).not.toThrow();
    },
    propertyTimeout(),
  );
});
