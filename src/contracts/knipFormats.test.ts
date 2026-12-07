// The Knip formats: the report holdline's reporter writes, read back, refused when newer or when a
// field moved; and the reporter input Knip hands, as the installed Knip's recording holds it.
import { Result, Schema } from "effect";
import { describe, expect, test } from "vitest";
import { recordedInput } from "../cli/testing/knipFixture.js";
import { holdline } from "./holdline.js";
import { KnipReporterInputShape } from "./knipReporterInput.js";

const SCHEMA = "https://unpkg.com/holdline@0.1.0/json/knip-report.schema.json";

const REPORT = {
  reported: ["exports", "files"],
  findings: [{ file: "src/b.ts", type: "exports", name: "unusedB" }],
  hints: [{ type: "entry-empty", identifier: "src/nope.ts" }],
};

describe("knip-report", () => {
  test("is written stamped and read back by parseDocument, at stamp 0.1.0", () => {
    const text = holdline.write("knip-report", REPORT);
    const parsed: unknown = JSON.parse(text);
    expect(parsed).toStrictEqual({ $schema: SCHEMA, ...REPORT });
    expect(holdline.parseDocument(text)).toStrictEqual({
      ok: true,
      format: "knip-report",
      stamp: "0.1.0",
      upgradedFrom: null,
      value: REPORT,
    });
  });

  test("written by a newer holdline, is newer-release", () => {
    const text = JSON.stringify({
      ...REPORT,
      $schema: "https://unpkg.com/holdline@0.5.0/json/knip-report.schema.json",
    });
    expect(holdline.parseDocument(text)).toMatchObject({
      ok: false,
      failure: { kind: "newer-release", format: "knip-report", stamp: "0.5.0", current: "0.1.0" },
    });
  });

  test("refuses a name that is not text, naming its path", () => {
    const text = JSON.stringify({
      $schema: SCHEMA,
      ...REPORT,
      findings: [{ file: "src/b.ts", type: "exports", name: 7 }],
    });
    expect(holdline.parseDocument(text)).toMatchObject({
      ok: false,
      failure: { kind: "invalid", path: "findings[0].name" },
    });
  });
});

describe("Knip's reporter input", () => {
  test("as Knip 6.53.0 hands it on the fixture, decodes", () => {
    const decoded = Schema.decodeUnknownResult(KnipReporterInputShape)({
      ...recordedInput(),
      write: (): void => undefined,
    });
    expect(Result.isSuccess(decoded)).toBe(true);
  });

  test("without its write function, is refused", () => {
    const decoded = Schema.decodeUnknownResult(KnipReporterInputShape)(recordedInput());
    expect(Result.isFailure(decoded)).toBe(true);
  });
});
