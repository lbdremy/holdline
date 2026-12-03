import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Effect } from "effect";
import * as Schema from "effect/Schema";
import { describe, expect, test } from "vitest";
import { Written, written } from "./index.js";
import { WRITTEN_FIXTURE } from "./conformance/cases.js";

const Fixture = Schema.Struct({
  cases: Schema.Array(
    Schema.Struct({ path: Schema.String, bytes: Schema.String, record: Written }),
  ),
});

// The one oracle of the written-file record: the library's Rust twin reads this same file.
const fixture = Schema.decodeUnknownSync(Fixture)(
  JSON.parse(readFileSync(new URL("./fixtures/written-record.json", import.meta.url), "utf8")),
);

const firstRecord = (): Written => {
  const record = fixture.cases[0]?.record;
  if (record === undefined) throw new Error("the fixture holds no case");
  return record;
};

describe("written", () => {
  test("holds two cases, a JSON document with a $schema and a Markdown file", () => {
    expect(fixture.cases.map((c) => c.path)).toStrictEqual(["out/a.json", "out/b.md"]);
    expect(fixture.cases[0]?.record.format).toBe(
      "https://docs.steme.dev/schemas/ledger/1.0.0.json",
    );
    expect(fixture.cases[1]?.record.format).toBeNull();
  });

  test.each(fixture.cases)(
    "makes the fixture's record of $path",
    async ({ path, bytes, record }) => {
      const made = await Effect.runPromise(written(path, new TextEncoder().encode(bytes)));
      expect(made).toStrictEqual(record);
    },
  );

  test.each(fixture.cases)(
    "agrees with node:crypto on the digest of $path",
    ({ bytes, record }) => {
      const digest = createHash("sha256").update(bytes, "utf8").digest("hex");
      expect(record.digest).toBe(`sha256:${digest}`);
      expect(record.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
    },
  );

  test("is the case the conformance suite's written.record makes", () => {
    const first = fixture.cases[0];
    expect(WRITTEN_FIXTURE.path).toBe(first?.path);
    expect(WRITTEN_FIXTURE.bytes).toBe(first?.bytes);
    expect(WRITTEN_FIXTURE.record).toStrictEqual(first?.record);
  });

  test("reads format as null for bytes that are not a JSON object holding a string $schema", async () => {
    const cases = ["[1]", "not json", '{"$schema": 1}', '{"a": 1}', "null", ""];
    const made = await Promise.all(
      cases.map((text) => Effect.runPromise(written("x", new TextEncoder().encode(text)))),
    );
    expect(made.map((record) => record.format)).toStrictEqual(cases.map(() => null));
  });

  test("encodes to the record's JSON through its schema", () => {
    const record = firstRecord();
    expect(Schema.encodeSync(Written)(record)).toStrictEqual(record);
  });
});
