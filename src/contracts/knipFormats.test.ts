// The Knip formats: the report holdline's reporter writes, read back, refused when newer or when a
// field moved; the baseline and the commands' answer, written and read back; and the reporter
// input Knip hands, as the installed Knip's recording holds it.
import { Result, Schema } from "effect";
import { describe, expect, test } from "vitest";
import { recordedInput } from "../cli/testing/knipFixture.js";
import { holdline } from "./holdline.js";
import { KnipReporterInputShape } from "./knipReporterInput.js";

const SCHEMA = "https://unpkg.com/@lbdremy/holdline@0.1.0/json/knip-report.schema.json";

const REPORT = {
  reported: ["exports", "files"],
  findings: [{ file: "src/b.ts", type: "exports", name: "unusedB" }],
  hints: [{ type: "entry-empty", identifier: "src/nope.ts" }],
  hintsGiven: true,
  configLoadErrors: false,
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
      $schema: "https://unpkg.com/@lbdremy/holdline@0.5.0/json/knip-report.schema.json",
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

describe("knip-baseline", () => {
  const BASELINE = {
    entries: [
      { file: "package.json", type: "dependencies", name: "left-pad", reason: "debt" },
      { file: "src/shapes.ts", type: "enumMembers", name: "Color.Teal", reason: "kept" },
    ],
  };

  test("is written $schema, then the spec's $comment, and read back at stamp 0.1.0", () => {
    const text = holdline.write("knip-baseline", BASELINE);
    const parsed: unknown = JSON.parse(text);
    expect(parsed).toStrictEqual({
      $schema: "https://unpkg.com/@lbdremy/holdline@0.1.0/json/knip-baseline.schema.json",
      $comment:
        "Written by holdline: the dead code Knip finds that this repository accepts, each with its reason. Remove the code and run `holdline knip prune` to remove an entry; only the maintainer adds one, by hand, with its reason.",
      ...BASELINE,
    });
    expect(holdline.parseDocument(text)).toStrictEqual({
      ok: true,
      format: "knip-baseline",
      stamp: "0.1.0",
      upgradedFrom: null,
      value: BASELINE,
    });
  });

  test("refuses an entry without a reason or with a count, naming its path", () => {
    const at = (entry: object): unknown =>
      holdline.parseDocument(
        JSON.stringify({ $schema: holdline.parse["knip-baseline"].url, entries: [entry] }),
      );
    expect(at({ file: "a.ts", type: "exports", name: "a" })).toMatchObject({
      ok: false,
      failure: { kind: "invalid", path: "entries[0].reason" },
    });
    expect(
      at({ file: "a.ts", type: "exports", name: "a", reason: "debt", count: 1 }),
    ).toMatchObject({ ok: false, failure: { kind: "invalid", path: "entries[0].count" } });
  });
});

describe("knip-answer", () => {
  const ANSWER = {
    tool: "knip" as const,
    command: "init" as const,
    ok: false,
    refused: { reason: "config-hints" as const, message: "Knip gave a configuration hint." },
    past: [],
    stale: [],
    unreasoned: [],
    hints: [{ type: "entry-empty", identifier: "src/nope.ts" }],
  };

  test("is written stamped and read back by parseDocument, at stamp 0.2.0", () => {
    const text = holdline.write("knip-answer", ANSWER);
    expect(holdline.parseDocument(text)).toStrictEqual({
      ok: true,
      format: "knip-answer",
      stamp: "0.2.0",
      upgradedFrom: null,
      value: ANSWER,
    });
  });

  const ENTRY = { file: "src/b.ts", type: "exports", name: "unusedB", reason: "debt" };
  const BODY = {
    tool: "knip",
    command: "raise",
    ok: true,
    past: [],
    stale: [],
    unreasoned: [],
    hints: [],
  };
  const RAISED = {
    from: { ref: "HEAD", commit: "a".repeat(40) },
    reason: "debt",
    added: [ENTRY],
    gone: [{ ...ENTRY, name: "goneB" }],
  };
  const read = (body: object, url = holdline.parse["knip-answer"].url): unknown =>
    holdline.parse["knip-answer"](JSON.stringify({ $schema: url, ...body }));

  test.each([
    ["a raise with what it raised", { ...BODY, raised: RAISED }],
    [
      "a raise refused for a modified baseline",
      { ...BODY, ok: false, refused: { reason: "baseline-modified", message: "Modified." } },
    ],
  ])("reads %s, at stamp 0.2.0", (_case, body) => {
    expect(read(body)).toMatchObject({ ok: true, stamp: "0.2.0", value: body });
  });

  test("refuses a key `raised` does not name, naming its path", () => {
    expect(read({ ...BODY, raised: { ...RAISED, written: true } })).toMatchObject({
      ok: false,
      failure: { kind: "invalid", path: "raised.written" },
    });
  });

  test("reads a 0.1.0 prune answer, upgraded to the same value", () => {
    const body = {
      ...BODY,
      command: "prune",
      pruned: { base: "origin/main", dropped: [ENTRY] },
    };
    const url = holdline.parse["knip-answer"].url.replace("@0.2.0", "@0.1.0");
    expect(read(body, url)).toStrictEqual({
      ok: true,
      format: "knip-answer",
      stamp: "0.2.0",
      upgradedFrom: "0.1.0",
      value: body,
    });
  });

  test("refuses a reason it does not name, naming its path", () => {
    const text = JSON.stringify({
      $schema: holdline.parse["knip-answer"].url,
      ...ANSWER,
      refused: { reason: "stdin-empty", message: "" },
    });
    expect(holdline.parseDocument(text)).toMatchObject({
      ok: false,
      failure: { kind: "invalid", path: "refused.reason" },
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
