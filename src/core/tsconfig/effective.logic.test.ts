// The effective value of each option (spec §4) over set and unset cases: strict covers its family
// unless a member is set otherwise, any other unset option takes TypeScript's default; and the
// looser options of a configuration, isolatedDeclarations asked only where declarations are emitted.
import { describe, expect, test } from "vitest";
import { emitsDeclarations, isJudged, looserOptions, unprintedValue } from "./effective.logic.js";
import type { Flags } from "./effective.logic.js";
import { parseVersion, STRICTEST_SET } from "./strictest.logic.js";

const V7 = parseVersion("7.0.2") ?? { major: 0, minor: 0, patch: 0 };
const V5 = parseVersion("5.9.3") ?? { major: 0, minor: 0, patch: 0 };

const flagsOf = (options: Readonly<Record<string, boolean>>): Flags =>
  new Map(Object.entries(options));

/** Every option of the set but the family's at its strictest, and `strict: true`. */
const STRICTEST: Readonly<Record<string, boolean>> = {
  strict: true,
  ...Object.fromEntries(
    STRICTEST_SET.filter(({ family }) => !family).map(({ option, strictest }) => [
      option,
      strictest,
    ]),
  ),
  declaration: true,
};

const FAMILY = "strictNullChecks";
const OTHER = "erasableSyntaxOnly";

/** The effective value of `option` in `flags` when it is looser, `strictest` when it is not. */
function valueOf(
  option: string,
  flags: Readonly<Record<string, boolean>>,
  at: typeof V7,
): boolean | null | "strictest" {
  const looser = looserOptions(flagsOf(flags), at).find((item) => item.option === option);
  return looser === undefined ? "strictest" : looser.value;
}

describe("an option's effective value", () => {
  test.each([
    {
      name: "a family member set false under strict",
      option: FAMILY,
      flags: { strict: true, strictNullChecks: false },
      at: V5,
      value: false,
    },
    {
      name: "a family member unset under strict: true",
      option: FAMILY,
      flags: { strict: true },
      at: V5,
      value: "strictest",
    },
    {
      name: "a family member unset under strict: false",
      option: FAMILY,
      flags: { strict: false },
      at: V7,
      value: false,
    },
    {
      name: "a family member unset, strict unset, before 6.0",
      option: FAMILY,
      flags: {},
      at: V5,
      value: false,
    },
    {
      name: "a family member unset, strict unset, at 7.0",
      option: FAMILY,
      flags: {},
      at: V7,
      value: "strictest",
    },
    {
      name: "another option set",
      option: OTHER,
      flags: { erasableSyntaxOnly: true },
      at: V7,
      value: "strictest",
    },
    {
      name: "another option unset, under strict",
      option: OTHER,
      flags: { strict: true },
      at: V7,
      value: false,
    },
    {
      name: "allowUnreachableCode unset",
      option: "allowUnreachableCode",
      flags: {},
      at: V7,
      value: null,
    },
  ])("$name is $value", ({ option, flags, at, value }) => {
    expect(valueOf(option, flags, at)).toBe(value);
  });
});

describe("the looser options", () => {
  test("are none for strict: true and every other option at its strictest", () => {
    expect(looserOptions(flagsOf(STRICTEST), V7)).toStrictEqual([]);
  });

  test("name strictNullChecks only when it is set false beside strict: true", () => {
    expect(looserOptions(flagsOf({ ...STRICTEST, strictNullChecks: false }), V7)).toStrictEqual([
      { option: "strictNullChecks", value: false, strictest: true },
    ]);
  });

  test("give an unset option with no boolean default as null, in the set's order", () => {
    const { allowUnreachableCode, skipLibCheck, ...rest } = STRICTEST;
    expect([allowUnreachableCode, skipLibCheck]).toStrictEqual([false, false]);
    expect(looserOptions(flagsOf({ ...rest, skipLibCheck: true }), V7)).toStrictEqual([
      { option: "allowUnreachableCode", value: null, strictest: false },
      { option: "skipLibCheck", value: true, strictest: false },
    ]);
  });

  test.each([
    {
      name: "declaration: true",
      emitting: { declaration: true },
      looser: ["isolatedDeclarations"],
    },
    {
      name: "composite: true",
      emitting: { declaration: false, composite: true },
      looser: ["isolatedDeclarations"],
    },
    { name: "neither", emitting: { declaration: false }, looser: [] },
  ])("ask isolatedDeclarations of a configuration with $name", ({ emitting, looser }) => {
    const { isolatedDeclarations, ...rest } = STRICTEST;
    expect(isolatedDeclarations).toBe(true);
    const flags = flagsOf({ ...rest, ...emitting });
    expect(looserOptions(flags, V7).map(({ option }) => option)).toStrictEqual(looser);
    expect(emitsDeclarations(flags)).toBe(looser.length > 0);
  });
});

describe("the value the pipe guard reads for an option tsc did not print", () => {
  test.each([
    { option: "declaration", flags: {}, value: false },
    { option: "strict", flags: {}, value: true },
    { option: "strictNullChecks", flags: { strict: false }, value: false },
    { option: "noUncheckedSideEffectImports", flags: {}, value: true },
    { option: "allowUnusedLabels", flags: {}, value: null },
  ])("is $value for $option", ({ option, flags, value }) => {
    expect(unprintedValue(option, flagsOf(flags))).toBe(value);
  });
});

describe("the options holdline judges, which the pipe guard compares", () => {
  test.each([
    "noUnusedLocals",
    "strictNullChecks",
    "isolatedDeclarations",
    "strict",
    "declaration",
    "composite",
  ])("%s is judged", (option) => {
    expect(isJudged(option)).toBe(true);
  });

  test.each(["noEmit", "noErrorTruncation", "pretty", "preserveConstEnums", "incremental"])(
    "%s is not",
    (option) => {
      expect(isJudged(option)).toBe(false);
    },
  );
});
