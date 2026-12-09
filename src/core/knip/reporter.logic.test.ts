// What holdline's Knip reporter prints: on the recorded input of Knip 6.53.0, the fixture's report;
// on hand-written inputs, each rule of what becomes a finding or a hint; and on an input whose
// field moved, no report and a message naming the field and the Knip it reads.
import { Schema } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import { KNIP_ACCEPTS } from "../../contracts/knipReporterInput.js";
import { recordedInput } from "../../cli/testing/knipFixture.js";
import { reporterOutput } from "./index.js";

/** The issue types the input must hold, each with no issue. */
const NO_ISSUES = Object.fromEntries(
  [
    "files",
    "dependencies",
    "devDependencies",
    "optionalPeerDependencies",
    "unlisted",
    "binaries",
    "unresolved",
    "exports",
    "types",
    "nsExports",
    "nsTypes",
    "enumMembers",
    "namespaceMembers",
    "duplicates",
  ].map((type) => [type, {}]),
);

/** A write that does nothing: the reporter's text is what `reporterOutput` answers. */
const write = (): void => undefined;

/** A reporter input that reports `exports` and `files`, with no issue and no hint, then `fields`. */
function inputWith(fields: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
  return {
    report: { exports: true, files: true, types: false },
    issues: NO_ISSUES,
    configurationHints: [],
    isDisableConfigHints: false,
    hasConfigLoadErrors: false,
    write,
    ...fields,
  };
}

/** The text the reporter prints for `options`; a message fails the test. */
function textOf(options: unknown): string {
  const output = reporterOutput(options);
  if (!output.ok) {
    throw new Error(output.message);
  }
  return output.text;
}

/** The report's body the reporter prints for `options`; a message fails the test. */
function bodyOf(options: unknown): unknown {
  const read = holdline.parse["knip-report"](textOf(options));
  if (!read.ok) {
    throw new Error(read.failure.message);
  }
  return read.value;
}

/** The message the reporter answers for `options`; a report fails the test. */
function messageOf(options: unknown): string {
  const output = reporterOutput(options);
  if (output.ok) {
    throw new Error(`a report was printed: ${output.text}`);
  }
  return output.message;
}

describe("the recorded input of Knip 6.53.0, on the fixture", () => {
  test("gives the fixture's findings by file, type and name, its reported types and its hint", () => {
    expect(bodyOf({ ...recordedInput(), write })).toStrictEqual({
      reported: [
        "binaries",
        "catalog",
        "catalogReferences",
        "dependencies",
        "devDependencies",
        "duplicates",
        "enumMembers",
        "exports",
        "files",
        "namespaceMembers",
        "optionalPeerDependencies",
        "subpaths",
        "types",
        "unlisted",
        "unresolved",
      ],
      findings: [
        { file: "package.json", type: "dependencies", name: "left-pad" },
        { file: "src/a.ts", type: "unlisted", name: "lodash" },
        { file: "src/a.ts", type: "unresolved", name: "./missing.js" },
        { file: "src/b.ts", type: "exports", name: "unusedB" },
        { file: "src/dup.ts", type: "duplicates", name: "a|b" },
        { file: "src/dup.ts", type: "exports", name: "b" },
        { file: "src/orphan.ts", type: "files", name: "src/orphan.ts" },
        { file: "src/shapes.ts", type: "enumMembers", name: "Color.Teal" },
      ],
      hints: [{ type: "entry-empty", identifier: "src/nope.ts" }],
      hintsGiven: true,
      configLoadErrors: false,
    });
  });

  test("is one stamped document, with no line, column or position and no final newline", () => {
    const text = textOf({ ...recordedInput(), write });
    expect(text).toMatch(
      /^\{\n {2}"\$schema": "https:\/\/unpkg\.com\/@lbdremy\/holdline@0\.1\.0\//u,
    );
    expect(text).not.toMatch(/"(?:line|col|pos)"/u);
    expect(text.endsWith("}")).toBe(true);
  });
});

describe("the findings", () => {
  test("are the issues rated error: an issue rated warn or off is dropped", () => {
    const issues = {
      ...NO_ISSUES,
      exports: {
        "src/a.ts": { kept: { severity: "error" }, warned: { severity: "warn" } },
        "src/b.ts": { off: { severity: "off" } },
      },
    };
    expect(bodyOf(inputWith({ issues }))).toMatchObject({
      findings: [{ file: "src/a.ts", type: "exports", name: "kept" }],
    });
  });

  test("are of the reported types only, an issue type Knip adds included", () => {
    const issues = {
      ...NO_ISSUES,
      types: { "src/a.ts": { Hidden: { severity: "error" } } },
      subpaths: { "package.json": { "./x": { severity: "error" } } },
    };
    const report = { exports: true, types: false, subpaths: true };
    expect(bodyOf(inputWith({ issues, report }))).toStrictEqual({
      reported: ["exports", "subpaths"],
      findings: [{ file: "package.json", type: "subpaths", name: "./x" }],
      hints: [],
      hintsGiven: true,
      configLoadErrors: false,
    });
  });

  test("name a duplicate export by its names joined with |", () => {
    const issues = { ...NO_ISSUES, duplicates: { "src/dup.ts": { "a|b": { severity: "error" } } } };
    const report = { duplicates: true };
    expect(bodyOf(inputWith({ issues, report }))).toStrictEqual({
      reported: ["duplicates"],
      findings: [{ file: "src/dup.ts", type: "duplicates", name: "a|b" }],
      hints: [],
      hintsGiven: true,
      configLoadErrors: false,
    });
  });

  test("are ordered by file, type and name by code point, each once, with / between folders", () => {
    const issues = {
      ...NO_ISSUES,
      exports: {
        "src\\b.ts": { zeta: { severity: "error" }, Alpha: { severity: "error" } },
        "src/b.ts": { zeta: { severity: "error" } },
        "src/B.ts": { é: { severity: "error" }, z: { severity: "error" } },
      },
      files: { "src\\b.ts": { "src\\b.ts": { severity: "error" } } },
    };
    expect(bodyOf(inputWith({ issues }))).toMatchObject({
      findings: [
        { file: "src/B.ts", type: "exports", name: "z" },
        { file: "src/B.ts", type: "exports", name: "é" },
        { file: "src/b.ts", type: "exports", name: "Alpha" },
        { file: "src/b.ts", type: "exports", name: "zeta" },
        { file: "src/b.ts", type: "files", name: "src/b.ts" },
      ],
    });
  });
});

describe("the hints", () => {
  test("are none when the run disables them, and the report says the run gave none", () => {
    const configurationHints = [{ type: "entry-empty", identifier: "src/nope.ts" }];
    expect(bodyOf(inputWith({ configurationHints, isDisableConfigHints: true }))).toMatchObject({
      hints: [],
      hintsGiven: false,
      configLoadErrors: false,
    });
    expect(bodyOf(inputWith({ configurationHints }))).toMatchObject({
      hints: configurationHints,
      hintsGiven: true,
      configLoadErrors: false,
    });
  });

  test("name a regular expression by its source, each hint once, ordered", () => {
    const configurationHints = [
      { type: "ignore", identifier: /^src\/gen\//u },
      { type: "entry-empty", identifier: "src/nope.ts" },
      { type: "entry-empty", identifier: "src/nope.ts", workspaceName: "." },
    ];
    expect(bodyOf(inputWith({ configurationHints }))).toMatchObject({
      hints: [
        { type: "entry-empty", identifier: "src/nope.ts" },
        { type: "ignore", identifier: String.raw`^src\/gen\/` },
      ],
    });
  });
});

describe("a configuration that failed to load", () => {
  test("is recorded when Knip says one did, and not otherwise", () => {
    expect(bodyOf(inputWith({ hasConfigLoadErrors: true }))).toMatchObject({
      configLoadErrors: true,
    });
    expect(bodyOf(inputWith({}))).toMatchObject({ configLoadErrors: false });
  });
});

describe("an input whose field moved", () => {
  test("without issues.exports, names the field and the Knip it reads", () => {
    const { exports: _dropped, ...issues } = NO_ISSUES;
    const message = messageOf(inputWith({ issues }));
    expect(message).toContain("cannot read issues.exports from what Knip gave it");
    expect(message).toContain(KNIP_ACCEPTS);
  });

  test("whose configurationHints is not a list, names the field and the Knip it reads", () => {
    const message = messageOf(inputWith({ configurationHints: "entry-empty" }));
    expect(message).toBe(
      `holdline's Knip reporter cannot read configurationHints from what Knip gave it (Expected array). It reads the reporter input of ${KNIP_ACCEPTS}: upgrade holdline, or run a Knip it reads.`,
    );
  });

  test("the recording without issues.exports gives no report", () => {
    const recorded = recordedInput();
    const { exports: _dropped, ...issues } = Schema.decodeUnknownSync(
      Schema.Record(Schema.String, Schema.Unknown),
    )(recorded["issues"]);
    expect(messageOf({ ...recorded, issues, write })).toContain("issues.exports");
  });

  test("without hasConfigLoadErrors, names it", () => {
    const { hasConfigLoadErrors: _dropped, ...input } = inputWith({});
    expect(messageOf(input)).toContain("cannot read hasConfigLoadErrors from what Knip gave it");
  });

  test("without write, names it", () => {
    const { write: _dropped, ...input } = inputWith({});
    expect(messageOf(input)).toContain("cannot read write from what Knip gave it");
  });
});
