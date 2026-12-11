// Where an Oxlint configuration stands with the type-escapes wiring, and the edit that wires it: it
// only inserts text, and the result reads as the original plus the plugin, its four rules as errors
// and the samples' override.
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { readJsonc } from "../jsoncText.js";
import { wire, wiringOf } from "./oxlintConfig.js";

const SOURCE = "./src/cli/typeEscapes.composition.ts";
const SAMPLES = "src/cli/testing/typeEscapes/samples/**";
const RULES = [
  "type-escapes/no-type-predicate",
  "type-escapes/no-assertion-function",
  "type-escapes/no-ambient-value",
  "type-escapes/no-definite-assignment",
] as const;

/** The byte-order mark. */
const BOM = String.fromCodePoint(65_279);

const at = (value: string): Readonly<Record<string, string>> =>
  Object.fromEntries(RULES.map((rule) => [rule, value]));

const OVERRIDE = { files: [SAMPLES], rules: at("off") };
const WIRED = { jsPlugins: [SOURCE], rules: at("error"), overrides: [OVERRIDE] };

describe("wiringOf", () => {
  test.each([
    { name: "an empty configuration", config: {}, state: "unwired" },
    {
      name: "other plugins, rules and overrides",
      config: {
        jsPlugins: ["./other.js"],
        rules: { curly: "error" },
        overrides: [{ files: [SAMPLES], rules: { curly: "off" } }],
      },
      state: "unwired",
    },
    { name: "the three parts", config: WIRED, state: "wired" },
    {
      name: "the plugin by its package export",
      config: { ...WIRED, jsPlugins: ["@lbdremy/holdline/oxlint-plugin"] },
      state: "wired",
    },
    { name: "the plugin without a rule", config: { jsPlugins: [SOURCE] }, state: "partial" },
    { name: "a rule without the plugin", config: { rules: at("error") }, state: "partial" },
    {
      name: "a rule at another severity",
      config: { ...WIRED, rules: { ...at("error"), [RULES[0]]: "warn" } },
      state: "partial",
    },
    { name: "a rule missing", config: { ...WIRED, rules: {} }, state: "partial" },
    { name: "the override missing", config: { ...WIRED, overrides: [] }, state: "partial" },
    {
      name: "the override narrowed to some files",
      config: {
        ...WIRED,
        overrides: [{ ...OVERRIDE, files: ["src/cli/testing/typeEscapes/samples/probe.ts"] }],
      },
      state: "partial",
    },
    {
      name: "the override narrowed by excluded files",
      config: { ...WIRED, overrides: [{ ...OVERRIDE, excludeFiles: ["**/probe.ts"] }] },
      state: "partial",
    },
    {
      name: "the override narrowed to some rules",
      config: { ...WIRED, overrides: [{ files: [SAMPLES], rules: { [RULES[0]]: "off" } }] },
      state: "partial",
    },
    {
      name: "the three parts and another override turning a rule off",
      config: { ...WIRED, overrides: [OVERRIDE, { files: ["src/**"], rules: at("off") }] },
      state: "partial",
    },
    {
      name: "a rule named by an override only",
      config: { overrides: [{ files: ["src/a.ts"], rules: { [RULES[0]]: "off" } }] },
      state: "partial",
    },
  ])("gives $state for $name", ({ config, state }) => {
    expect(wiringOf(JSON.stringify(config)).kind).toBe(state);
  });

  test("names what a partial configuration holds and what it misses", () => {
    const config = {
      jsPlugins: [SOURCE],
      rules: { ...at("error"), [RULES[3]]: "warn" },
      overrides: [{ files: ["src/a.ts"], rules: { [RULES[0]]: "off" } }],
    };
    expect(wiringOf(JSON.stringify(config))).toStrictEqual({
      kind: "partial",
      present: [
        `jsPlugins loads "${SOURCE}"`,
        'rules sets "type-escapes/no-type-predicate" to "error"',
        'rules sets "type-escapes/no-assertion-function" to "error"',
        'rules sets "type-escapes/no-ambient-value" to "error"',
        'rules sets "type-escapes/no-definite-assignment" to "warn"',
        'an override on ["src/a.ts"] naming type-escapes/no-type-predicate',
      ],
      missing: [
        'rules setting "type-escapes/no-definite-assignment" to "error"',
        `the override turning the four rules off on ${SAMPLES}`,
      ],
    });
  });

  test.each([
    { text: '{ "rules": {', message: "CloseBraceExpected at offset 12" },
    { text: "[]", message: "its root is not an object" },
    { text: '{ "jsPlugins": "a" }', message: "its jsPlugins is not an array" },
    { text: '{ "rules": [] }', message: "its rules is not an object" },
    {
      text: '{ "overrides": {} }',
      message: "its overrides is not an array of objects whose rules is an object",
    },
  ])("cannot read $text", ({ text, message }) => {
    expect(wiringOf(text)).toStrictEqual({ kind: "unreadable", message });
    expect(wire(text)).toBe(text);
  });
});

/** Whether `after` is `before`'s characters with others inserted among them. */
function onlyInserted(before: string, after: string): boolean {
  let index = 0;
  for (const char of after) {
    if (char === before.charAt(index)) {
      index += 1;
    }
  }
  return index === before.length;
}

/** Whether `line` is `candidate`, or `candidate` with one comma taken out. */
const sameButComma = (candidate: string, line: string): boolean =>
  candidate === line ||
  [...candidate.matchAll(/,/gu)].some(
    ({ index }) => `${candidate.slice(0, index)}${candidate.slice(index + 1)}` === line,
  );

/** Whether each line of `before` is a line of `after`, in order, at most a comma added to it. */
function linesKept(before: string, after: string): boolean {
  const lines = after.split("\n");
  let from = 0;
  return before.split("\n").every((line) => {
    const found = lines.findIndex(
      (candidate, index) => index >= from && sameButComma(candidate, line),
    );
    from = found + 1;
    return found !== -1;
  });
}

const objectOf = (value: unknown): Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null ? Object.fromEntries(Object.entries(value)) : {};
const list = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

function decoded(text: string): Readonly<Record<string, unknown>> {
  const parsed = readJsonc(text);
  return objectOf(parsed.ok ? parsed.value : undefined);
}

/** `text` wired, which only inserted and reads as `text` with the three parts. */
function expectWired(text: string): string {
  const wired = wire(text);
  expect(onlyInserted(text, wired)).toBe(true);
  const before = decoded(text);
  expect(decoded(wired)).toStrictEqual({
    ...before,
    jsPlugins: [...list(before["jsPlugins"]), SOURCE],
    rules: { ...objectOf(before["rules"]), ...at("error") },
    overrides: [...list(before["overrides"]), OVERRIDE],
  });
  expect(wiringOf(wired).kind).toBe("wired");
  return wired;
}

describe("wire", () => {
  test("inserts the plugin after `plugins`, the rules and the samples' override", () => {
    const text = [
      "{",
      '  "plugins": ["eslint"],',
      '  "rules": {',
      '    "curly": "error" // braces',
      "  },",
      '  "overrides": [',
      '    { "files": ["*.config.ts"] }',
      "  ]",
      "}",
      "",
    ].join("\n");
    expect(expectWired(text)).toBe(
      [
        "{",
        '  "plugins": ["eslint"],',
        `  "jsPlugins": ["${SOURCE}"],`,
        '  "rules": {',
        '    "curly": "error", // braces',
        '    "type-escapes/no-type-predicate": "error",',
        '    "type-escapes/no-assertion-function": "error",',
        '    "type-escapes/no-ambient-value": "error",',
        '    "type-escapes/no-definite-assignment": "error"',
        "  },",
        '  "overrides": [',
        '    { "files": ["*.config.ts"] },',
        "    // The samples show each rule's failing forms on purpose; their own tests hold them.",
        "    {",
        `      "files": ["${SAMPLES}"],`,
        '      "rules": {',
        '        "type-escapes/no-type-predicate": "off",',
        '        "type-escapes/no-assertion-function": "off",',
        '        "type-escapes/no-ambient-value": "off",',
        '        "type-escapes/no-definite-assignment": "off"',
        "      }",
        "    }",
        "  ]",
        "}",
        "",
      ].join("\n"),
    );
  });

  test.each([
    { name: "nothing in it", text: "{}" },
    { name: "no `plugins`, no `overrides`", text: '{\n  "rules": {\n    "yoda": "error"\n  }\n}' },
    { name: "an empty `rules`", text: '{\n  "plugins": [],\n  "rules": {},\n  "overrides": []\n}' },
    { name: "trailing commas", text: '{\n  "rules": {\n    "yoda": "error",\n  },\n}\n' },
    { name: "CRLF", text: '{\r\n  "plugins": [],\r\n  "rules": {\r\n  }\r\n}\r\n' },
    { name: "a comment on the last line", text: '{\n  "plugins": [] // the plugins\n}\n' },
    { name: "a plugin already, on one line", text: '{\n  "jsPlugins": ["./other.js"]\n}\n' },
    { name: "a plugin already, one a line", text: '{\n  "jsPlugins": [\n    "./a.js"\n  ]\n}\n' },
    { name: "an empty `jsPlugins`", text: '{\n  "jsPlugins": []\n}\n' },
    { name: "a byte-order mark", text: `${BOM}{\n  "rules": {}\n}\n` },
  ])("only inserts into a configuration with $name", ({ text }) => {
    const wired = expectWired(text);
    expect(wired.startsWith(BOM)).toBe(text.startsWith(BOM));
    expect(/(?<!\r)\n/u.test(wired)).toBe(!text.includes("\r\n"));
  });

  test("leaves a wired configuration as it is", () => {
    expect(wire(JSON.stringify(WIRED))).toBe(JSON.stringify(WIRED));
  });
});

/** A configuration's layout, as a hand-written file varies it. */
const styles = fc.record({
  eol: fc.constantFrom("\n", "\r\n"),
  unit: fc.constantFrom("  ", "    ", "\t"),
  trailingComma: fc.boolean(),
  comment: fc.constantFrom("", " // why", " /* why */"),
});
type Style = Readonly<typeof styles extends fc.Arbitrary<infer T> ? T : never>;

/** `value` written with every object and array over several lines. */
function written(value: unknown, style: Style, indent: string): string {
  if (typeof value !== "object" || value === null) {
    return JSON.stringify(value);
  }
  const inner = `${indent}${style.unit}`;
  const items = Array.isArray(value)
    ? value.map((item: unknown) => written(item, style, inner))
    : Object.entries(objectOf(value)).map(
        ([key, member]) => `${JSON.stringify(key)}: ${written(member, style, inner)}`,
      );
  const lines = items.map((item, index) => {
    const comma = index < items.length - 1 || style.trailingComma ? "," : "";
    return `${inner}${item}${comma}${style.comment}`;
  });
  const [open, close] = Array.isArray(value) ? ["[", "]"] : ["{", "}"];
  return [open, ...lines, `${indent}${close}`].join(style.eol);
}

const members = fc.record(
  {
    plugins: fc.subarray(["eslint", "typescript"]),
    jsPlugins: fc.subarray(["./a.js", "b-plugin"]),
    rules: fc.constantFrom({}, { curly: "error" }, { curly: "error", yoda: "off" }),
    overrides: fc.array(fc.constant({ files: ["*.ts"] }), { maxLength: 2 }),
    ignorePatterns: fc.constant(["dist/"]),
  },
  { requiredKeys: [] },
);

const texts = fc
  .tuple(members, styles, fc.constantFrom(0, 1))
  .map(([config, style, ends]) => `${written(config, style, "")}${style.eol.repeat(ends)}`);

describe("wire, on generated configurations", () => {
  test("keeps every line, in order, and reads as the original with the three parts", () => {
    fc.assert(
      fc.property(texts, (text) => {
        expect(linesKept(text, expectWired(text))).toBe(true);
      }),
      { seed: 20_261_211, numRuns: 300 },
    );
  });
});
