// The strictest set as the spec's table gives it (§6): each option asked from the release its row
// names, isolatedDeclarations only where declarations are emitted, a release above 7.0 held to
// 7.0's set; and the versions it is chosen for.
import { describe, expect, test } from "vitest";
import {
  defaultOf,
  isNewerThanNewest,
  parseVersion,
  setFor,
  STRICTEST_SET,
} from "./strictest.logic.js";
import type { Version } from "./strictest.logic.js";

/** The version `text` spells; a text that is none fails the test. */
function version(text: string): Version {
  const parsed = parseVersion(text);
  if (parsed === undefined) {
    throw new Error(`not a version: ${text}`);
  }
  return parsed;
}

const optionsOf = (at: string, emits = true): readonly string[] =>
  setFor(version(at), emits).map(({ option }) => option);

/** The spec's table: each option and its strictest value. */
const TABLE = [
  ["noImplicitAny", true],
  ["strictNullChecks", true],
  ["strictFunctionTypes", true],
  ["strictBindCallApply", true],
  ["strictPropertyInitialization", true],
  ["strictBuiltinIteratorReturn", true],
  ["useUnknownInCatchVariables", true],
  ["alwaysStrict", true],
  ["noUncheckedIndexedAccess", true],
  ["exactOptionalPropertyTypes", true],
  ["noPropertyAccessFromIndexSignature", true],
  ["noImplicitOverride", true],
  ["noImplicitReturns", true],
  ["noFallthroughCasesInSwitch", true],
  ["noUnusedLocals", true],
  ["noUnusedParameters", true],
  ["allowUnreachableCode", false],
  ["allowUnusedLabels", false],
  ["verbatimModuleSyntax", true],
  ["isolatedModules", true],
  ["erasableSyntaxOnly", true],
  ["noUncheckedSideEffectImports", true],
  ["forceConsistentCasingInFileNames", true],
  ["skipLibCheck", false],
  ["isolatedDeclarations", true],
] as const;

/** The options the spec's table asks from a release, that release and the last one before it. */
const ASKED_FROM = [
  { option: "strictBuiltinIteratorReturn", since: "5.6.0", before: "5.5.4" },
  { option: "useUnknownInCatchVariables", since: "4.4.0", before: "4.3.5" },
  { option: "noUncheckedIndexedAccess", since: "4.1.0", before: "4.0.8" },
  { option: "exactOptionalPropertyTypes", since: "4.4.0", before: "4.3.5" },
  { option: "noPropertyAccessFromIndexSignature", since: "4.2.0", before: "4.1.6" },
  { option: "noImplicitOverride", since: "4.3.0", before: "4.2.4" },
  { option: "verbatimModuleSyntax", since: "5.0.0", before: "4.9.5" },
  { option: "erasableSyntaxOnly", since: "5.8.0", before: "5.7.3" },
  { option: "noUncheckedSideEffectImports", since: "5.6.0", before: "5.5.4" },
  { option: "isolatedDeclarations", since: "5.5.0", before: "5.4.5" },
];

const ASKED = new Set(ASKED_FROM.map(({ option }) => option));

describe("the strictest set", () => {
  test("holds the spec's options, in its order, at their strictest values", () => {
    expect(STRICTEST_SET.map(({ option, strictest }) => [option, strictest])).toStrictEqual(
      TABLE.map(([option, strictest]) => [option, strictest]),
    );
  });

  test("names the eight members of the strict family", () => {
    expect(STRICTEST_SET.filter(({ family }) => family)).toHaveLength(8);
  });

  test.each(ASKED_FROM)(
    "asks $option from TypeScript $since, not $before",
    ({ option, since, before }) => {
      expect(optionsOf(since)).toContain(option);
      expect(optionsOf(before)).not.toContain(option);
    },
  );

  test("asks the other options always, of TypeScript 3.0.0 too", () => {
    const always = TABLE.map(([option]) => option).filter((option) => !ASKED.has(option));
    expect(always).toHaveLength(15);
    expect(optionsOf("3.0.0")).toStrictEqual(always);
  });

  test("asks isolatedDeclarations only where declarations are emitted", () => {
    expect(optionsOf("7.0.2", true)).toContain("isolatedDeclarations");
    expect(optionsOf("7.0.2", false)).not.toContain("isolatedDeclarations");
    expect(optionsOf("7.0.2", false)).toHaveLength(24);
  });

  test("holds a release above 7.0 to 7.0's set, and names it newer", () => {
    expect(optionsOf("9.0.0")).toStrictEqual(optionsOf("7.0.2"));
    expect(isNewerThanNewest(version("7.1.0"))).toBe(true);
    expect(isNewerThanNewest(version("9.0.0"))).toBe(true);
    expect(isNewerThanNewest(version("7.0.9"))).toBe(false);
    expect(isNewerThanNewest(version("5.7.3"))).toBe(false);
  });
});

describe("TypeScript's defaults", () => {
  test.each([
    { option: "strict", at: "5.9.3", value: false },
    { option: "strict", at: "6.0.0", value: true },
    { option: "strict", at: "9.0.0", value: true },
    { option: "noUncheckedSideEffectImports", at: "5.9.3", value: false },
    { option: "noUncheckedSideEffectImports", at: "7.0.2", value: true },
    { option: "forceConsistentCasingInFileNames", at: "4.9.5", value: false },
    { option: "forceConsistentCasingInFileNames", at: "5.0.0", value: true },
    { option: "allowUnreachableCode", at: "7.0.2", value: null },
    { option: "allowUnusedLabels", at: "4.1.0", value: null },
    { option: "skipLibCheck", at: "7.0.2", value: false },
    { option: "erasableSyntaxOnly", at: "7.0.2", value: false },
  ])("$option is $value at $at", ({ option, at, value }) => {
    expect(defaultOf(option, version(at))).toBe(value);
  });
});

describe("versions", () => {
  test.each([
    { text: "7.0.2", parsed: { major: 7, minor: 0, patch: 2 } },
    { text: "7.1.0-beta", parsed: { major: 7, minor: 1, patch: 0 } },
    { text: "10.20.30-rc.1", parsed: { major: 10, minor: 20, patch: 30 } },
  ])("reads $text", ({ text, parsed }) => {
    expect(parseVersion(text)).toStrictEqual(parsed);
  });

  test.each(["7", "7.0", "v7.0.2", "7.0.2.1", "07.0.2", "7.0.2-", "", "latest"])(
    "reads no version from %j",
    (text) => {
      expect(parseVersion(text)).toBeUndefined();
    },
  );

  test("are compared on their numbers, a suffix ignored", () => {
    // erasableSyntaxOnly is asked from 5.8: 5.10 is above it as a number, not as text.
    expect(optionsOf("5.10.0")).toContain("erasableSyntaxOnly");
    expect(optionsOf("5.8.0-beta")).toContain("erasableSyntaxOnly");
    expect(optionsOf("5.7.9-rc")).not.toContain("erasableSyntaxOnly");
  });
});
