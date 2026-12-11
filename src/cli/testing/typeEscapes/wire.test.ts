// `pnpm wire:type-escapes` in scratch git repositories (wireScratch.ts): what it writes and raises,
// what it refuses, and what it leaves alone.
import { readFileSync } from "node:fs";
import path from "node:path";
import { Result, Schema } from "effect";
import { beforeAll, describe, expect, test } from "vitest";
import { readJsonc } from "../../../adapters/engines/jsoncText.js";
import { wire, wiringOf } from "../../../adapters/engines/testing/oxlintConfig.js";
import { git, hashOf } from "../../../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../../../adapters/testing/fixtureRepository.js";
import type { Ran } from "../runHoldline.js";
import { ROOT } from "./samples.js";
import * as wiring from "./wireScratch.js";

const { BASELINE, CONFIG, SAMPLES, SLOW_MS, scratch, wireIn } = wiring;

const CLOSING =
  "Read each entry, give a reason where `debt` is not the truth, then format and commit .oxlintrc.json and oxlint-baseline.json. Nothing was committed.\n";

const predicate = (name: string): string =>
  `export const ${name} = (value: unknown): value is string => typeof value === "string";\n`;

const Rules = Schema.Record(Schema.String, Schema.Unknown);
const decodeConfig = Schema.decodeUnknownResult(
  Schema.Struct({
    jsPlugins: Schema.Array(Schema.String),
    rules: Rules,
    overrides: Schema.Array(Schema.Struct({ files: Schema.Array(Schema.String), rules: Rules })),
  }),
);

/** The repository's configuration, decoded. */
function configIn(repository: FixtureRepository): ReturnType<typeof decodeConfig> {
  const parsed = readJsonc(repository.read(CONFIG));
  return decodeConfig(parsed.ok ? parsed.value : parsed.message);
}

const isEscape = (rule: string): boolean => rule.startsWith("type-escapes/");

wiring.holdOwnFiles();

describe("the wiring of an unwired repository", () => {
  let repository: FixtureRepository;
  let head = "";
  let ran: Ran;

  beforeAll(() => {
    repository = scratch({ "src/a.ts": `${predicate("isText")}${predicate("isName")}` });
    repository.commit();
    head = hashOf(repository.dir);
    ran = wireIn(repository.dir);
  }, SLOW_MS);

  test("ac-wire-writes: keeps every line, a comma added at most", () => {
    const fixture = readFileSync(wiring.FIXTURE, "utf8");
    expect(wiring.linesLost(fixture, repository.read(CONFIG))).toStrictEqual([]);
  });

  test("ac-self-on: loads the plugin from source, its rules errors, off on the samples only", () => {
    const { jsPlugins, rules, overrides } = Result.getOrThrow(configIn(repository));
    expect(jsPlugins).toStrictEqual(["./src/cli/typeEscapes.composition.ts"]);
    const escapes = Object.keys(rules).filter((rule) => isEscape(rule));
    expect(escapes.map((rule) => rules[rule])).toStrictEqual(["error", "error", "error", "error"]);
    const turningOff = overrides.filter((override) =>
      Object.keys(override.rules).some((rule) => isEscape(rule)),
    );
    expect(turningOff).toStrictEqual([
      { files: [`${SAMPLES}/**`], rules: Object.fromEntries(escapes.map((rule) => [rule, "off"])) },
    ]);
  });

  test("ac-wire-raise: raises what the code has, with the reason debt, no sample's", () => {
    expect(ran).toMatchObject({ code: 0, stderr: "" });
    expect(wiring.entriesIn(repository)).toStrictEqual([
      {
        file: "src/a.ts",
        rule: "type-escapes/no-type-predicate",
        kind: "diagnostic",
        count: 2,
        reason: "debt",
      },
    ]);
    expect(ran.stdout).toMatch(
      /^✓ \.oxlintrc\.json: the type-escapes plugin on, its four rules as errors, off on the samples\n✓ raised oxlint-baseline\.json from HEAD/u,
    );
    expect(ran.stdout).toContain("→ format oxlint-baseline.json");
    expect(ran.stdout.endsWith(CLOSING)).toBe(true);
  });

  test("ac-wire-no-commit: commits and stages nothing, and changes the two files only", () => {
    expect(hashOf(repository.dir)).toBe(head);
    expect(git(repository.dir, ["status", "--porcelain"])).toBe(` M ${CONFIG}\n M ${BASELINE}\n`);
  });

  test(
    "ac-wire-idempotent: says already wired a second time and changes nothing",
    () => {
      const bytes = [repository.read(CONFIG), repository.read(BASELINE)];
      expect(wireIn(repository.dir)).toStrictEqual({
        code: 0,
        stdout: "✓ already wired: .oxlintrc.json loads the type-escapes plugin; nothing changed\n",
        stderr: "",
      });
      expect([repository.read(CONFIG), repository.read(BASELINE)]).toStrictEqual(bytes);
    },
    SLOW_MS,
  );
});

describe("a configuration the wiring does not edit", () => {
  test.each([
    {
      name: "a partial one",
      text: '{ "jsPlugins": ["./src/cli/typeEscapes.composition.ts"] }\n',
      stderr: [
        "✗ .oxlintrc.json holds part of the type-escapes wiring",
        "  there:",
        '    jsPlugins loads "./src/cli/typeEscapes.composition.ts"',
        "  missing:",
        '    rules setting "type-escapes/no-type-predicate" to "error"',
        '    rules setting "type-escapes/no-assertion-function" to "error"',
        '    rules setting "type-escapes/no-ambient-value" to "error"',
        '    rules setting "type-escapes/no-definite-assignment" to "error"',
        `    the override turning the four rules off on ${SAMPLES}/**`,
        "  Complete or remove the hand edit, then run `pnpm wire:type-escapes` again. Nothing was changed.",
        "",
      ].join("\n"),
    },
    {
      name: "a wired one with another override turning a rule off",
      text: `${JSON.stringify({
        jsPlugins: ["./src/cli/typeEscapes.composition.ts"],
        rules: Object.fromEntries(
          [
            "no-type-predicate",
            "no-assertion-function",
            "no-ambient-value",
            "no-definite-assignment",
          ].map((rule) => [`type-escapes/${rule}`, "error"]),
        ),
        overrides: [
          {
            files: [`${SAMPLES}/**`],
            rules: Object.fromEntries(
              [
                "no-type-predicate",
                "no-assertion-function",
                "no-ambient-value",
                "no-definite-assignment",
              ].map((rule) => [`type-escapes/${rule}`, "off"]),
            ),
          },
          { files: ["src/**"], rules: { "type-escapes/no-type-predicate": "off" } },
        ],
      })}\n`,
      stderr: [
        "✗ .oxlintrc.json holds part of the type-escapes wiring",
        "  there:",
        '    jsPlugins loads "./src/cli/typeEscapes.composition.ts"',
        '    rules sets "type-escapes/no-type-predicate" to "error"',
        '    rules sets "type-escapes/no-assertion-function" to "error"',
        '    rules sets "type-escapes/no-ambient-value" to "error"',
        '    rules sets "type-escapes/no-definite-assignment" to "error"',
        `    the override turning the four rules off on ${SAMPLES}/**`,
        '    an override on ["src/**"] naming type-escapes/no-type-predicate',
        "  missing:",
        "    nothing: an override above turns a type-escapes rule off",
        "  Complete or remove the hand edit, then run `pnpm wire:type-escapes` again. Nothing was changed.",
        "",
      ].join("\n"),
    },
    {
      name: "an unreadable one",
      text: "[]\n",
      stderr: "✗ .oxlintrc.json cannot be read: its root is not an object\n",
    },
  ])("is refused with 2: $name", ({ text, stderr }) => {
    const repository = scratch({ [CONFIG]: text });
    repository.commit();
    expect(wireIn(repository.dir)).toStrictEqual({ code: 2, stdout: "", stderr });
    expect(git(repository.dir, ["status", "--porcelain"])).toBe("");
  });
});

describe("what raise ends with", () => {
  test(
    "a refused raise puts .oxlintrc.json back byte for byte, with raise's code",
    () => {
      // HEAD holds no baseline: the one in the working copy is not committed.
      const repository = scratch({ ".gitignore": `node_modules\n${BASELINE}\n` });
      repository.commit();
      const bytes = repository.read(CONFIG);
      const ran = wireIn(repository.dir);
      expect(ran.code).toBe(2);
      expect(ran.stderr).toContain("HEAD holds no oxlint-baseline.json");
      expect(ran.stderr).toMatch(
        /✗ raise wrote nothing: \.oxlintrc\.json is put back as it was\.\n$/u,
      );
      expect(repository.read(CONFIG)).toBe(bytes);
      expect(repository.read(BASELINE)).toBe(wiring.EMPTY);
    },
    SLOW_MS,
  );

  test(
    "a directive that names no rule keeps both files, with raise's 1",
    () => {
      const repository = scratch({
        "src/a.ts": `// oxlint-disable-next-line\n${predicate("isText")}`,
      });
      repository.commit();
      const ran = wireIn(repository.dir);
      expect(ran.code).toBe(1);
      expect(ran.stdout.endsWith(CLOSING)).toBe(true);
      expect(Result.isSuccess(configIn(repository))).toBe(true);
    },
    SLOW_MS,
  );
});

describe("ac-wire-scratch-only", () => {
  test("the tests' runner refuses to run the wiring outside a temporary folder", () => {
    expect(() => wireIn(ROOT)).toThrow("temporary folder only");
  });
});

describe("package.json", () => {
  test("runs the wiring as wire:type-escapes", () => {
    const decode = Schema.decodeUnknownSync(
      Schema.fromJsonString(
        Schema.Struct({ scripts: Schema.Record(Schema.String, Schema.String) }),
      ),
    );
    const { scripts } = decode(readFileSync(path.join(ROOT, "package.json"), "utf8"));
    expect(scripts["wire:type-escapes"]).toBe("tsx src/cli/testing/typeEscapes/wire.ts");
  });
});

/** holdline's own .oxlintrc.json; that file wired, by the command when it is not yet; and whether
 *  the wiring tests' fixture is a copy of it, which matters only until it is wired. */
function ownConfig(): {
  readonly text: string;
  readonly wired: string;
  readonly fixtureHolds: boolean;
} {
  const text = readFileSync(path.join(ROOT, CONFIG), "utf8");
  const already = wiringOf(text).kind === "wired";
  return {
    text,
    wired: already ? text : wire(text),
    fixtureHolds: already || readFileSync(wiring.FIXTURE, "utf8") === text,
  };
}

describe("holdline's own .oxlintrc.json", () => {
  test("is what the wiring tests edit, or is already wired", () => {
    const { text, wired, fixtureHolds } = ownConfig();
    expect(wiringOf(wired).kind).toBe("wired");
    expect(wiring.linesLost(text, wired)).toStrictEqual([]);
    expect(fixtureHolds).toBe(true);
  });
});
