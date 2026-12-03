// In-phase checks of the CLI-argument property's inputs: the property program offers every path
// `PROGRAM_SHAPES` names, the vocabulary read from it is what its usage spec prints, and the
// generators draw the program's own command paths.
import { Effect, Exit } from "effect";
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { runner } from "./run.js";
import { memoryIo } from "../contract/conformance/memoryIo.js";
import { fullName, usageSpec } from "../contract/index.js";
import {
  anyArgv,
  argvVocabulary,
  knownArgv,
  type ArgvCase,
} from "../testing/property/argvInputs.js";
import {
  ARGV_GUARD_EXIT,
  PROGRAM_SHAPES,
  argvProgram,
  declaredExitCodes,
} from "../testing/property/argvProgram.js";
import { checkProperty, propertyTimeout } from "../testing/property/harness.js";

// The seed of the sample that checks the known source reaches every command path: fixed, so the
// check is reproducible.
const SAMPLE_SEED = 20_261_116;
const SAMPLE_SIZE = 1000;

const startsWith = (argv: ReadonlyArray<string>, words: ReadonlyArray<string>): boolean =>
  words.every((word, index) => argv[index] === word);

/** What a run ended with: its code when it succeeded, else the whole exit. */
const valueOrExit = <A, E>(exit: Exit.Exit<A, E>): A | Exit.Exit<A, E> =>
  Exit.isSuccess(exit) ? exit.value : exit;

/** An option as the usage spec writes it: its long name, then its alias when it has one. */
const optionNode = (option: { readonly long: string; readonly alias?: string | undefined }) =>
  option.alias === undefined ? option.long : `${option.long} ${option.alias}`;

/** The words of `words` that `spec` does not hold. */
const missingFrom = (spec: string, words: ReadonlyArray<string>): ReadonlyArray<string> =>
  words.filter((word) => !spec.includes(word));

/** A known argv of another origin starts with the words its origin names: a retired word after
 *  its group's path, or a root word (the format option may be attached: `--usage-format=kdl`). */
const startsWithNamedWords = (
  value: ArgvCase,
  retired: ReadonlyArray<ReadonlyArray<string>>,
  roots: ReadonlySet<string>,
): boolean => {
  if (value.origin === "known-retired") {
    return retired.some((words) => startsWith(value.argv, words));
  }
  return value.origin === "known-root" && roots.has((value.argv[0] ?? "").split("=")[0] ?? "");
};

/** An arbitrary case holds at most six strings, and a string stdin. */
const isArbitraryCase = (value: ArgvCase): boolean =>
  value.argv.length <= 6 &&
  value.argv.every((word) => typeof word === "string") &&
  typeof value.stdin === "string";

describe("the property program", () => {
  test.each(PROGRAM_SHAPES)("the property program offers $name", ({ holds }) => {
    expect(holds(argvProgram())).toBe(true);
  });

  test("names each shape once, in kebab-case, with a one-line reason", () => {
    const names = PROGRAM_SHAPES.map((shape) => shape.name);
    expect(new Set(names).size).toBe(names.length);
    for (const shape of PROGRAM_SHAPES) {
      expect(shape.name).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(shape.reason).not.toMatch(/\n/);
      expect(shape.reason.length).toBeGreaterThan(0);
    }
  });

  test("is a program the runner runs, not one it refuses as misdeclared", () => {
    const program = argvProgram();
    const memory = memoryIo({ argv: ["pair", "a", "b"] });
    const exit = Effect.runSyncExit(runner.run(program, memory.io));
    expect(valueOrExit(exit)).toBe(0);
    expect(memory.out()).toBe("pair\n");
  });

  test("declaredExitCodes holds neither the refused nor the defect code", () => {
    const program = argvProgram();
    const codes = declaredExitCodes(program);
    expect(codes.has(program.exits.refused)).toBe(false);
    expect(codes.has(program.exits.defect)).toBe(false);
    expect(program.exits.refused).not.toBe(program.exits.defect);
    expect(codes.has(0)).toBe(true);
    expect(codes.has(ARGV_GUARD_EXIT)).toBe(true);
  });
});

describe("the argv vocabulary", () => {
  test("every vocabulary word appears in the program's usage spec", () => {
    const program = argvProgram();
    const vocabulary = argvVocabulary(program);
    const spec = usageSpec(program);
    const words: string[] = [];
    for (const command of vocabulary.commands) {
      for (const word of command.path) words.push(`cmd ${word}`);
      for (const option of command.options) words.push(optionNode(option));
    }
    for (const group of vocabulary.groups) for (const word of group.path) words.push(`cmd ${word}`);
    for (const option of vocabulary.programOptions) words.push(option.long);
    words.push(...vocabulary.usage, `version "${program.version}"`);
    expect(missingFrom(spec, words)).toStrictEqual([]);
    // The positionals the vocabulary counts are the `arg` nodes the spec writes.
    const counted = vocabulary.commands.reduce((sum, command) => sum + command.arguments, 0);
    const written = spec.split("\n").filter((line) => line.trim().startsWith("arg ")).length;
    expect(counted).toBe(written);
  });

  test("the words the usage spec never prints are exactly the retired and the runner's own", () => {
    const program = argvProgram();
    const vocabulary = argvVocabulary(program);
    const spec = usageSpec(program);
    // A retired word is never in the usage spec.
    for (const word of vocabulary.groups.flatMap((group) => group.retired)) {
      expect(spec, `retired word ${word}`).not.toContain(word);
    }
    for (const word of vocabulary.commands.flatMap((command) => command.retiredOptions)) {
      expect(spec, `retired option ${word}`).not.toContain(word);
    }
    // `--version` and its letter are the runner's: the spec carries the version, not its flags.
    expect(vocabulary.version).toStrictEqual(["--version", `-${program.versionAlias}`]);
  });
});

describe("the argv generators", () => {
  test(
    "every known argv starts with a full command path of the program",
    () => {
      const program = argvProgram();
      const paths = program.commands.map(fullName);
      expect(() => {
        checkProperty(
          knownArgv(program).filter((value) => value.origin === "known"),
          (value) => paths.some((path) => startsWith(value.argv, path)),
        );
      }).not.toThrow();
    },
    propertyTimeout(),
  );

  test(
    "the other known origins start with the words they name",
    () => {
      const program = argvProgram();
      const vocabulary = argvVocabulary(program);
      const retired = vocabulary.groups.flatMap((group) =>
        group.retired.map((word) => [...group.path, word]),
      );
      const roots = new Set([
        ...vocabulary.usage,
        ...vocabulary.version,
        ...vocabulary.programOptions.map((option) => option.long),
        "help",
      ]);
      expect(() => {
        checkProperty(
          knownArgv(program).filter((value) => value.origin !== "known"),
          (value) => startsWithNamedWords(value, retired, roots),
        );
      }).not.toThrow();
    },
    propertyTimeout(),
  );

  test("the known source reaches every command path", () => {
    const program = argvProgram();
    const sample = fc.sample(knownArgv(program), { numRuns: SAMPLE_SIZE, seed: SAMPLE_SEED });
    const missed = program.commands
      .map(fullName)
      .filter((path) => !sample.some((value) => startsWith(value.argv, path)))
      .map((path) => path.join(" "));
    expect(missed, `paths the sample missed: ${missed.join(", ")}`).toStrictEqual([]);
    const origins = new Set(sample.map((value) => value.origin));
    expect([...origins].toSorted()).toStrictEqual(["known", "known-retired", "known-root"]);
  });

  test(
    "the arbitrary source draws at most six words of its two kinds",
    () => {
      const seen = new Set<ArgvCase["origin"]>();
      checkProperty(anyArgv(), (value) => {
        seen.add(value.origin);
        return isArbitraryCase(value);
      });
      expect([...seen].toSorted()).toStrictEqual(["any-strings", "option-like"]);
    },
    propertyTimeout(),
  );
});
