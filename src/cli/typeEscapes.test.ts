// The type-escapes plugin, run by the installed Oxlint over every sample and the probe, once without
// `--type-aware` and once with it: each sample is reported at exactly the lines its expected.ts
// gives, by its own rule only, the samples cover every form of spec §5.17, the probe's four messages
// say what to do, and every sample is in the program `pnpm typecheck` checks.
import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Result, Schema } from "effect";
import { beforeAll, describe, expect, test } from "vitest";
import typeEscapes from "./typeEscapes.composition.js";
import {
  listSamples,
  PROBE,
  ROOT,
  RULES,
  runPlugin,
  sampleFiles,
  sampleProblems,
} from "./testing/typeEscapes/samples.js";
import type { PluginDiagnostic, RuleListing } from "./testing/typeEscapes/samples.js";

/** What `tsc --showConfig -p <project>` resolves of the compiler options the samples depend on. */
const decodeShownConfig = Schema.decodeUnknownResult(
  Schema.fromJsonString(
    Schema.Struct({
      compilerOptions: Schema.Struct({
        erasableSyntaxOnly: Schema.Boolean,
        skipLibCheck: Schema.Boolean,
      }),
    }),
  ),
);

/** The compiler options `project` (from the root) resolves, as `tsc --showConfig` prints them. */
function resolvedOptions(project: string): {
  readonly erasableSyntaxOnly: boolean;
  readonly skipLibCheck: boolean;
} {
  const tsc = path.join(ROOT, "node_modules/.bin/tsc");
  const { stdout } = spawnSync(tsc, ["--showConfig", "-p", project], {
    cwd: ROOT,
    encoding: "utf8",
  });
  const decoded = decodeShownConfig(stdout);
  if (Result.isFailure(decoded)) {
    throw new Error(`tsc --showConfig -p ${project} wrote no readable configuration:\n${stdout}`);
  }
  return decoded.success.compilerOptions;
}

let listings: readonly RuleListing[] = [];
let plain: readonly PluginDiagnostic[] = [];
let typed: readonly PluginDiagnostic[] = [];

/** The diagnostic's place, which orders a report: file, line, rule. */
const place = (diagnostic: PluginDiagnostic): string =>
  `${diagnostic.file}:${String(diagnostic.line).padStart(6, "0")}:${diagnostic.rule}`;

/** A report in a stable order: by file, then line, then rule. */
function ordered(diagnostics: readonly PluginDiagnostic[]): readonly PluginDiagnostic[] {
  const sorted = [...diagnostics];
  sorted.sort((left, right) => place(left).localeCompare(place(right)));
  return sorted;
}

/** `names` in code point order. */
function sortedNames(names: readonly string[]): readonly string[] {
  const sorted = [...names];
  sorted.sort();
  return sorted;
}

beforeAll(() => {
  listings = listSamples();
  const files = [...sampleFiles(listings), PROBE];
  plain = ordered(runPlugin(files, { typeAware: false }));
  typed = ordered(runPlugin(files, { typeAware: true }));
}, 120_000);

describe("the samples", () => {
  test("each is reported at exactly its expected lines, by its own rule only", () => {
    expect(sampleProblems(listings, plain)).toStrictEqual([]);
  });

  test("the plugin reports the same with and without --type-aware", () => {
    expect(typed).toStrictEqual(plain);
  });

  test("the plugin reports something, so the run is not empty", () => {
    expect(plain.length).toBeGreaterThan(0);
  });

  // Spec §5.17: each form the rule reports, or does not, has its sample.
  test.each([
    ["no-type-predicate", "a function declaration", "fails/functionDeclaration.ts"],
    ["no-type-predicate", "an arrow", "fails/arrow.ts"],
    ["no-type-predicate", "a method with `this is T`", "fails/method.ts"],
    ["no-type-predicate", "a callback", "fails/callback.ts"],
    ["no-type-predicate", "an inferred predicate", "passes/arrow.ts"],
    ["no-type-predicate", "an inferred callback predicate", "passes/callback.ts"],
    ["no-type-predicate", "a decoder's own predicate", "passes/functionDeclaration.ts"],
    ["no-type-predicate", "a plain boolean function", "passes/plainBoolean.ts"],
    ["no-type-predicate", "a bodyless signature", "passes/bodylessSignature.ts"],
    ["no-assertion-function", "a function declaration", "fails/functionDeclaration.ts"],
    ["no-assertion-function", "a method with `asserts this`", "fails/method.ts"],
    ["no-assertion-function", "an arrow with a bare `asserts x`", "fails/arrow.ts"],
    [
      "no-assertion-function",
      "a function returning the decoded value",
      "passes/functionDeclaration.ts",
    ],
    ["no-assertion-function", "a bodyless signature", "passes/bodylessSignature.ts"],
    ["no-ambient-value", "a `declare const`", "fails/declareConst.ts"],
    ["no-ambient-value", "a `declare function`", "fails/declareFunction.ts"],
    ["no-ambient-value", "a `declare` class field", "fails/declareField.ts"],
    ["no-ambient-value", "a value in a `declare global` block", "fails/declareGlobal.ts"],
    ["no-ambient-value", "a value in a `.d.ts` file", "fails/declarationFile.d.ts"],
    ["no-ambient-value", "a declared enum", "fails/declareEnum.ts"],
    ["no-ambient-value", "a type-only module augmentation", "passes/moduleAugmentation.ts"],
    ["no-ambient-value", "a `.d.ts` file of types only", "passes/typesOnly.d.ts"],
    ["no-definite-assignment", "`let x!: T`", "fails/variable.ts"],
    ["no-definite-assignment", "a class field `x!: T`", "fails/field.ts"],
    ["no-definite-assignment", "a value set at its declaration", "passes/variable.ts"],
    ["no-definite-assignment", "a field set in the constructor", "passes/field.ts"],
    ["no-definite-assignment", "an optional field", "passes/optionalField.ts"],
  ] as const)("%s has %s as %s", (rule, _form, samplePath) => {
    const listing = listings.find((entry) => entry.rule === rule);
    expect(listing?.samples.map((sample) => sample.path)).toContain(samplePath);
  });

  test("each is in the program pnpm typecheck checks", () => {
    const tsc = path.join(ROOT, "node_modules/.bin/tsc");
    const { stdout } = spawnSync(tsc, ["--listFilesOnly", "-p", "tsconfig.test.json"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    const program = new Set(
      stdout
        .split("\n")
        .filter((line) => line !== "")
        // tsc names files from PWD, which keeps a symbolic link the shell was entered through,
        // so each is compared by its real path.
        .map((line) =>
          path
            .relative(ROOT, realpathSync(path.resolve(ROOT, line)))
            .split(path.sep)
            .join("/"),
        ),
    );
    const missing = [...sampleFiles(listings), PROBE].filter((file) => !program.has(file));
    expect(missing).toStrictEqual([]);
    expect(resolvedOptions("tsconfig.test.json")).toStrictEqual({
      erasableSyntaxOnly: true,
      skipLibCheck: false,
    });
  });
});

describe("the probe", () => {
  test.each([
    [
      "no-type-predicate",
      "`value is Fact` is a type predicate the compiler takes on trust. Decode instead (`const isFact = Schema.is(Fact)`), or let the compiler infer it; an accepted one is an oxlint-baseline.json entry, not a directive.",
    ],
    [
      "no-assertion-function",
      "`asserts value is Fact` makes an assertion function the compiler takes on trust. Return the decoded value instead (`Schema.decodeUnknownSync(Fact)(value)`) and use it; an accepted one is an oxlint-baseline.json entry, not a directive.",
    ],
    [
      "no-ambient-value",
      "`typeEscapesProbeRename: (from: string) => string` is an ambient value the compiler takes on trust: nothing checks it exists at run time. Import it from the module that defines it, or define it here; an accepted one is an oxlint-baseline.json entry, not a directive.",
    ],
    [
      "no-definite-assignment",
      "`ready!: boolean` carries a definite-assignment ! the compiler takes on trust. Set the value where it is declared or in the constructor, or make it optional; an accepted one is an oxlint-baseline.json entry, not a directive.",
    ],
  ] as const)("%s reports it once, naming the construct and the baseline", (rule, message) => {
    const reported = plain.filter((diagnostic) => diagnostic.file === PROBE);
    expect(reported.filter((diagnostic) => diagnostic.rule === rule)).toStrictEqual([
      expect.objectContaining({ rule, message }),
    ]);
  });

  test.each([
    ["no-type-predicate", "type predicate"],
    ["no-assertion-function", "assertion function"],
    ["no-ambient-value", "ambient value"],
    ["no-definite-assignment", "definite-assignment !"],
  ] as const)("the %s message says %s and names oxlint-baseline.json", (rule, words) => {
    const messages = plain
      .filter((entry) => entry.file === PROBE)
      .filter((entry) => entry.rule === rule)
      .map((entry) => entry.message);
    expect(messages).toStrictEqual([expect.stringContaining(words)]);
    expect(messages).toStrictEqual([expect.stringContaining("oxlint-baseline.json")]);
  });
});

describe("a declared field", () => {
  test("is told to be set in the constructor, not imported", () => {
    const file = "src/cli/testing/typeEscapes/samples/noAmbientValue/fails/declareField.ts";
    expect(plain.filter((diagnostic) => diagnostic.file === file)).toStrictEqual([
      expect.objectContaining({
        rule: "no-ambient-value",
        message:
          "`id` is a declared field the compiler takes on trust: nothing sets it. Set it in the constructor or where it is declared; an accepted one is an oxlint-baseline.json entry, not a directive.",
      }),
    ]);
  });
});

describe("a declaration file of any extension TypeScript reads as one", () => {
  test.each(["values.d.mts", "values.d.cts", "values.d.css.ts"])(
    "%s: its value is reported, as in a .d.ts file",
    (name) => {
      const dir = mkdtempSync(path.join(os.tmpdir(), "holdline-declaration-"));
      try {
        const file = path.join(dir, name);
        writeFileSync(file, "export const typeEscapesValue: string;\n");
        expect(
          runPlugin([file], { typeAware: false }).map(({ rule, line }) => [rule, line]),
        ).toStrictEqual([["no-ambient-value", 1]]);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );
});

describe("an enum the module defines", () => {
  test.each([false, true])(
    "is not reported, beside a declared enum that is (typeAware: %s)",
    (typeAware) => {
      const dir = mkdtempSync(path.join(os.tmpdir(), "holdline-enum-"));
      try {
        writeFileSync(
          path.join(dir, "tsconfig.json"),
          JSON.stringify({ compilerOptions: { strict: true }, include: ["*.ts"] }),
        );
        const body = '  Low = "low",\n  High = "high",\n}\n';
        const enumFile = path.join(dir, "enum.ts");
        const declaredFile = path.join(dir, "declared.ts");
        writeFileSync(enumFile, `export enum Level {\n${body}`);
        writeFileSync(declaredFile, `export declare enum Level {\n${body}`);
        const diagnostics = runPlugin([enumFile, declaredFile], { typeAware });
        const on = (file: string): readonly PluginDiagnostic[] =>
          diagnostics.filter(
            (diagnostic) =>
              realpathSync(path.resolve(ROOT, diagnostic.file)) === realpathSync(file),
          );
        expect(on(enumFile)).toStrictEqual([]);
        expect(on(declaredFile).map(({ rule, line }) => [rule, line])).toStrictEqual([
          ["no-ambient-value", 1],
        ]);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );
});

describe("holdline's own contracts", () => {
  test("narrow without a construct the plugin reports", () => {
    const files = ["src/contracts/format.ts", "src/contracts/formats.ts"];
    expect(runPlugin(files, { typeAware: false })).toStrictEqual([]);
  });
});

describe("the plugin's default export", () => {
  test("is named type-escapes and defines the four rules, none taking options", () => {
    expect(typeEscapes.meta.name).toBe("type-escapes");
    expect(sortedNames(Object.keys(typeEscapes.rules))).toStrictEqual(
      sortedNames(RULES.map(({ rule }) => rule)),
    );
    for (const rule of Object.values(typeEscapes.rules)) {
      expect(rule.meta.schema).toStrictEqual([]);
      expect(rule.meta.type).toBe("problem");
    }
  });
});
