import { readFileSync } from "node:fs";
import { Schema } from "effect";
import { describe, expect, test } from "vitest";

// Every place that calls holdline names its base: `check --base origin/main`, `prune --base HEAD`.
// The files are read as the maintainer committed them; no copy of the wiring lives here but the
// strings the spec names.

const root = new URL("./", import.meta.url);
const read = (file: string): string => readFileSync(new URL(file, root), "utf8");

/** Whether `value` is an object of string keys, decided by its decoder. */
const isRecord = Schema.is(Schema.Record(Schema.String, Schema.Unknown));

function field(value: unknown, key: string): unknown {
  return isRecord(value) ? value[key] : undefined;
}

const list = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

const strings = (value: unknown): readonly string[] =>
  list(value).flatMap((item) => (typeof item === "string" ? [item] : []));

/** The holdline commands of a shell line: it is split on `|` and `&&`, and what is left is read. */
function holdlineCommands(line: string): readonly string[] {
  return line
    .split(/\||&&/u)
    .map((part) => part.trim())
    .filter((part) => part.startsWith("pnpm holdline "));
}

const isCheck = (command: string): boolean => /^pnpm holdline \S+ check(?: |$)/u.test(command);
const isPrune = (command: string): boolean => /^pnpm holdline \S+ prune(?: |$)/u.test(command);

const checksEndWithBase = (commands: readonly string[]): boolean =>
  commands
    .filter((command) => isCheck(command))
    .every((command) => command.endsWith(" --base origin/main"));
const prunesEndWithBase = (commands: readonly string[]): boolean =>
  commands
    .filter((command) => isPrune(command))
    .every((command) => command.endsWith(" --base HEAD"));

const scriptsField = field(JSON.parse(read("package.json")), "scripts");
const scripts = new Map<string, string>(
  isRecord(scriptsField)
    ? Object.entries(scriptsField).flatMap(([name, line]): [string, string][] =>
        typeof line === "string" ? [[name, line]] : [],
      )
    : [],
);
const script = (name: string): string => scripts.get(name) ?? "";

/** The command strings of a step's `command`: a string, a pipe's elements, or a list of both. */
function commandStrings(command: unknown): readonly string[] {
  if (typeof command === "string") {
    return [command];
  }
  if (Array.isArray(command)) {
    return command.flatMap((item) => commandStrings(item));
  }
  return strings(field(command, "pipe"));
}

const phax: unknown = JSON.parse(read("phax.json"));
const standard = field(field(phax, "gateProfiles"), "standard");
const beforeGate = list(field(standard, "beforeGate"));
const steps = list(field(standard, "steps"));

const gateHoldline = steps
  .flatMap((step) => commandStrings(field(step, "command")))
  .filter((command) => command.startsWith("pnpm holdline "));

const writesOf = (id: string): readonly string[] =>
  beforeGate.flatMap((step) =>
    field(step, "id") === id ? strings(field(step, "protectedWrites")) : [],
  );

const checkCommands = (name: string): readonly string[] =>
  holdlineCommands(script(name)).filter((command) => isCheck(command));
const pruneCommands = (name: string): readonly string[] =>
  holdlineCommands(script(name)).filter((command) => isPrune(command));

describe("package.json", () => {
  test.each(["lint", "knip", "tsconfig:check"])("%s checks against origin/main", (name) => {
    expect(checkCommands(name).length).toBeGreaterThan(0);
    expect(checksEndWithBase(checkCommands(name))).toBe(true);
  });

  test.each(["lint:prune", "knip:prune", "tsconfig:prune"])("%s prunes from HEAD", (name) => {
    expect(pruneCommands(name).length).toBeGreaterThan(0);
    expect(prunesEndWithBase(pruneCommands(name))).toBe(true);
  });

  test("a script that drops --base is caught", () => {
    const line = script("lint").replace(" --base origin/main", "");
    expect(checksEndWithBase(holdlineCommands(line))).toBe(false);
    const pruning = script("lint:prune").replace(" --base HEAD", "");
    expect(prunesEndWithBase(holdlineCommands(pruning))).toBe(false);
  });

  test("gen:json-schemas formats what it writes, so that a release cut passes format:check", () => {
    expect(script("gen:json-schemas")).toMatch(/ && oxfmt json$/u);
  });
});

describe(".github/workflows/ci.yml", () => {
  const ci = read(".github/workflows/ci.yml");

  test("the checkout fetches the whole history", () => {
    expect(ci).toMatch(
      /uses: actions\/checkout@[^\n]*\n\s+with:\n(?:\s+[^\n]*\n)*?\s+fetch-depth: 0\n/u,
    );
  });

  test.each(["pnpm tsconfig:check", "pnpm lint", "pnpm knip", "pnpm release:cut --rehearse"])(
    "still runs %s",
    (command) => {
      expect(ci).toContain(`run: ${command}\n`);
    },
  );
});

describe("phax.json", () => {
  test("the baselines stay protected", () => {
    expect(strings(field(phax, "protectedPaths"))).toContain("*-baseline.json");
  });

  test("the three before-gate steps keep their protected writes", () => {
    expect(writesOf("prune-tsconfig")).toStrictEqual(["tsconfig-baseline.json"]);
    expect(writesOf("prune-lint")).toStrictEqual(["oxlint-baseline.json"]);
    expect(writesOf("prune-dead-code")).toStrictEqual(["knip-baseline.json"]);
  });

  test("every holdline prune of the before-gate steps starts from HEAD", () => {
    const prunes = beforeGate
      .flatMap((step) => commandStrings(field(step, "command")))
      .filter((command) => isPrune(command));
    expect(prunes).toHaveLength(4);
    expect(prunesEndWithBase(prunes)).toBe(true);
  });

  test("the gate's holdline commands are the four the spec names", () => {
    expect(gateHoldline).toStrictEqual([
      "pnpm holdline tsconfig check --base origin/main",
      "pnpm holdline tsconfig check --project tsconfig.test.json --base origin/main",
      "pnpm holdline oxlint check --base origin/main",
      "pnpm holdline knip check --report reports/knip-default.json --report - --base origin/main",
    ]);
  });

  test("no command string holds a shell operator", () => {
    const every = [...beforeGate, ...steps].flatMap((step) =>
      commandStrings(field(step, "command")),
    );
    expect(every.length).toBeGreaterThan(0);
    expect(every.filter((command) => /\||&&|>/u.test(command))).toStrictEqual([]);
  });
});
