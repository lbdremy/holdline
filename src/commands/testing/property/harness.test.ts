// The property harness: its report and replay line, its seed and budget, the variables it
// refuses, and the shell's environment it reads them from. Every call that is not about the
// shell's environment hands the harness an explicit env object, so a deep pass run with
// PROPERTY_SEED=random and PROPERTY_RUNS=2000 cannot change it.
import * as fc from "fast-check";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
  checkProperty,
  DEFAULT_PROPERTY_RUNS,
  PropertyConfigError,
  propertyTimeout,
  readPropertyParameters,
  replayCommand,
  runProperty,
  seedNotice,
} from "./harness.js";

const FILE = "src/commands/testing/property/harness.test.ts";

const locationOf = (title: string): { readonly file: string; readonly name: string } => ({
  file: FILE,
  name: `harness > ${title}`,
});

// The sorted distinct numbers of the input, except that it drops the last one whenever the input
// holds a duplicate. Deliberately broken, so a property over it has a counter-example to report.
const dedupeSorted = (numbers: readonly number[]): readonly number[] => {
  const distinct = [...new Set(numbers)].toSorted((a, b) => a - b);
  return distinct.length < numbers.length ? distinct.slice(0, -1) : distinct;
};

const dedupesToSortedDistinct = (numbers: readonly number[]): boolean => {
  const expected = [...new Set(numbers)].toSorted((a, b) => a - b);
  return JSON.stringify(dedupeSorted(numbers)) === JSON.stringify(expected);
};

const numberLists = fc.array(fc.integer({ min: 0, max: 20 }));

// The message of the error `run` throws; fails when it returns or throws something else.
const thrownMessage = (run: () => unknown): string => {
  try {
    run();
  } catch (error) {
    if (error instanceof Error) return error.message;
    throw new Error(`threw a non-error: ${String(error)}`, { cause: error });
  }
  throw new Error("returned instead of throwing");
};

// The failure `dedupesToSortedDistinct` meets under `env`; fails when the property passes.
const failureUnder = (
  env: Readonly<Record<string, string>>,
  title: string,
): Extract<ReturnType<typeof runProperty<readonly number[]>>, { readonly kind: "failed" }> => {
  const outcome = runProperty(numberLists, dedupesToSortedDistinct, {
    env,
    location: locationOf(title),
  });
  if (outcome.kind !== "failed") throw new Error("the broken dedupe passed its property");
  return outcome;
};

// The inputs a passing property met, in order, under no variable.
const inputsOfOneRun = (title: string): readonly (readonly number[])[] => {
  const inputs: (readonly number[])[] = [];
  runProperty(
    numberLists,
    (numbers) => {
      inputs.push(numbers);
      return true;
    },
    { env: {}, location: locationOf(title) },
  );
  return inputs;
};

const PRINT_TITLE = "prints the seed, the path, the shrunk literal and a replay line";
const RERUN_TITLE = "replays the same shrunk counter-example from the printed seed and path";
const SEED_TITLE = "generates the same inputs on every run while the seed is unset";
const BUDGET_TITLE = "checks 100 inputs unless PROPERTY_RUNS sets another count";

describe("harness", () => {
  test("prints the seed, the path, the shrunk literal and a replay line", () => {
    const outcome = failureUnder({}, PRINT_TITLE);
    expect(outcome.report).toContain(String(outcome.seed));
    expect(outcome.report).toContain(outcome.path);
    expect(outcome.report).toContain(outcome.literal);
    expect(JSON.parse(outcome.literal)).toStrictEqual(outcome.counterexample);
    expect(outcome.replay).toBe(
      `PROPERTY_SEED=${outcome.seed} PROPERTY_PATH=${outcome.path} pnpm test ${FILE} -t '^harness > prints the seed, the path, the shrunk literal and a replay line$'`,
    );
    expect(outcome.report).toContain(outcome.replay);
  });

  test("replays the same shrunk counter-example from the printed seed and path", () => {
    const first = failureUnder({}, RERUN_TITLE);
    const again = failureUnder(
      { PROPERTY_SEED: String(first.seed), PROPERTY_PATH: first.path },
      RERUN_TITLE,
    );
    expect(again.counterexample).toStrictEqual(first.counterexample);
    expect(again.literal).toBe(first.literal);
  });

  test("generates the same inputs on every run while the seed is unset", () => {
    expect(inputsOfOneRun(SEED_TITLE)).toHaveLength(DEFAULT_PROPERTY_RUNS);
    expect(inputsOfOneRun(SEED_TITLE)).toStrictEqual(inputsOfOneRun(SEED_TITLE));
    expect(readPropertyParameters({}).seedSource).toBe("default");

    const random = readPropertyParameters({ PROPERTY_SEED: "random" });
    expect(random.seedSource).toBe("random");
    expect(seedNotice(random)).toBe(
      `Property seed ${random.seed} (PROPERTY_SEED=random); replay with PROPERTY_SEED=${random.seed}`,
    );

    const fixed = readPropertyParameters({ PROPERTY_SEED: "12345" });
    expect(fixed.seed).toBe(12_345);
    expect(fixed.seedSource).toBe("env");
  });

  test("checks 100 inputs unless PROPERTY_RUNS sets another count", () => {
    expect(readPropertyParameters({}).runs).toBe(DEFAULT_PROPERTY_RUNS);
    expect(DEFAULT_PROPERTY_RUNS).toBe(100);
    expect(readPropertyParameters({ PROPERTY_RUNS: "2000" }).runs).toBe(2000);
    expect(readPropertyParameters({}, { defaultRuns: 40 }).runs).toBe(40);
    expect(readPropertyParameters({ PROPERTY_RUNS: "2000" }, { defaultRuns: 40 }).runs).toBe(2000);

    let calls = 0;
    const outcome = runProperty(
      numberLists,
      () => {
        calls += 1;
        return true;
      },
      { env: {}, location: locationOf(BUDGET_TITLE) },
    );
    expect(outcome).toMatchObject({ kind: "passed", runs: 100 });
    expect(calls).toBe(100);
  });
});

describe("harness configuration", () => {
  test.each<readonly [string, Readonly<Record<string, string>>, string]>([
    ["a seed that is not an integer", { PROPERTY_SEED: "abc" }, "PROPERTY_SEED"],
    ["a seed beyond int32", { PROPERTY_SEED: String(2 ** 31) }, "PROPERTY_SEED"],
    ["no runs", { PROPERTY_RUNS: "0" }, "PROPERTY_RUNS"],
    ["runs that are not a number", { PROPERTY_RUNS: "ten" }, "PROPERTY_RUNS"],
    ["a malformed path", { PROPERTY_SEED: "1", PROPERTY_PATH: "1:a" }, "PROPERTY_PATH"],
    ["a path without a fixed seed", { PROPERTY_PATH: "1:2" }, "PROPERTY_PATH"],
  ])("refuses %s, naming the variable", (_name, env, variable) => {
    expect(() => readPropertyParameters(env)).toThrow(PropertyConfigError);
    expect(thrownMessage(() => readPropertyParameters(env))).toContain(variable);
  });

  test("names the test exactly in the replay line, its regular expression escaped", () => {
    expect(replayCommand(7, "1:2", { file: "a.test.ts", name: "x > it's (1+1)" })).toBe(
      String.raw`PROPERTY_SEED=7 PROPERTY_PATH=1:2 pnpm test a.test.ts -t '^x > it'\''s \(1\+1\)$'`,
    );
  });
});

describe("the shell's environment", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("sets the inputs a property checks and its timeout through PROPERTY_RUNS", () => {
    vi.stubEnv("PROPERTY_RUNS", "150");
    let calls = 0;
    checkProperty(fc.integer(), () => {
      calls += 1;
      return true;
    });
    expect(calls).toBe(150);
    expect(propertyTimeout()).toBe(60_000);
  });

  test("replays a failure from the PROPERTY_SEED and PROPERTY_PATH its replay line prints", () => {
    const first = failureUnder({ PROPERTY_SEED: "4242" }, "shell replay");
    vi.stubEnv("PROPERTY_SEED", String(first.seed));
    vi.stubEnv("PROPERTY_PATH", first.path);
    const replayed = thrownMessage(() => {
      checkProperty(numberLists, dedupesToSortedDistinct);
    });
    expect(replayed).toContain(`Counter-example:\n  ${first.literal}`);
  });

  test("refuses a PROPERTY_SEED the shell set that is not a seed", () => {
    vi.stubEnv("PROPERTY_SEED", "abc");
    expect(() => {
      checkProperty(fc.integer(), () => true);
    }).toThrow(PropertyConfigError);
  });
});
