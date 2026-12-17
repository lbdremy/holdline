import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

// Every place that calls holdline names its base: `check --base origin/main`, `prune --base HEAD`.
// The files are read as the maintainer committed them; no copy of the wiring lives here but the
// strings the spec names.

const root = new URL("./", import.meta.url);
const read = (file: string): string => readFileSync(new URL(file, root), "utf8");

/** The entries of `value` when it is an object of string keys, and none otherwise. */
const entries = (value: unknown): readonly (readonly [string, unknown])[] =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? Object.entries(value) : [];

function field(value: unknown, key: string): unknown {
  return new Map(entries(value)).get(key);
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

const scripts = new Map<string, string>(
  entries(field(JSON.parse(read("package.json")), "scripts")).flatMap(
    ([name, line]): [string, string][] => (typeof line === "string" ? [[name, line]] : []),
  ),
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

/**
 * The text of a workflow's job `name`: from its `  name:` line to the next line indented by exactly
 * two spaces, or to the end of the file. Empty when the job is absent.
 */
function jobText(workflow: string, name: string): string {
  const lines = workflow.split("\n");
  const start = lines.indexOf(`  ${name}:`);
  if (start === -1) {
    return "";
  }
  const next = lines.findIndex((line, index) => index > start && /^ {2}\S/u.test(line));
  return lines.slice(start, next === -1 ? lines.length : next).join("\n");
}

/** True only when the job runs bare `pnpm release:cut --rehearse` with no `env:` at job or step level. */
const rehearsesEveryCheck = (job: string): boolean =>
  /^\s*run: pnpm release:cut --rehearse\s*$/mu.test(job) && !/^\s*env:/mu.test(job);

/** The keys of a workflow's own `env:` block, which reach every job, the rehearsal's included. */
function workflowEnvKeys(workflow: string): readonly string[] {
  const start = workflow.indexOf("\nenv:\n");
  if (start === -1) {
    return [];
  }
  const block = workflow.slice(start + "\nenv:\n".length).split("\n");
  const end = block.findIndex((line) => !line.startsWith("  "));
  return block
    .slice(0, end === -1 ? block.length : end)
    .flatMap((line) => /^ {2}(?<key>[A-Z0-9_]+):/u.exec(line)?.groups?.["key"] ?? []);
}

/** Whether a workflow's own env sets only what reaches no release check: the one variable that
 *  runs JavaScript actions on Node 24. A key such as FAIL_ON would turn the audit's high findings
 *  into a pass in the rehearsal. */
const envKeepsEveryCheck = (workflow: string): boolean =>
  workflowEnvKeys(workflow).every((key) => key === "FORCE_JAVASCRIPT_ACTIONS_TO_NODE24");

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

  describe("the rehearsal job", () => {
    const job = jobText(ci, "rehearsal");

    test("runs on every pull request and on push to main", () => {
      expect(ci.slice(0, ci.indexOf("\npermissions:"))).toContain(
        "on:\n  push:\n    branches: [main]\n  pull_request:\n    branches: [main]\n",
      );
    });

    test("checks out the whole history", () => {
      expect(job).toMatch(
        /uses: actions\/checkout@[^\n]*\n\s+with:\n(?:\s+[^\n]*\n)*?\s+fetch-depth: 0\n/u,
      );
    });

    test("installs the tools mise.toml pins with mise-action, then the dependencies", () => {
      expect(job).toContain("uses: jdx/mise-action@");
      expect(job).toContain("run: pnpm install --frozen-lockfile");
    });

    test("runs bare pnpm release:cut --rehearse with no argument or environment variable", () => {
      expect(rehearsesEveryCheck(job)).toBe(true);
    });

    test("a rehearsal job that appends an argument or sets an environment variable is caught", () => {
      const withArgument = job.replace(
        "run: pnpm release:cut --rehearse",
        "run: pnpm release:cut --rehearse --fast",
      );
      const withEnv = job.replace(
        "        run: pnpm release:cut --rehearse",
        '        env:\n          SKIP: "1"\n        run: pnpm release:cut --rehearse',
      );
      expect(withArgument).not.toBe(job);
      expect(withEnv).not.toBe(job);
      expect(rehearsesEveryCheck(withArgument)).toBe(false);
      expect(rehearsesEveryCheck(withEnv)).toBe(false);
    });

    test("the workflow's own env sets nothing a release check reads", () => {
      expect(workflowEnvKeys(ci)).toStrictEqual(["FORCE_JAVASCRIPT_ACTIONS_TO_NODE24"]);
      expect(envKeepsEveryCheck(ci)).toBe(true);
    });

    test("a workflow-level env that a release check reads is caught", () => {
      const withFailOn = ci.replace(
        "\nenv:\n  FORCE_JAVASCRIPT_ACTIONS_TO_NODE24: true\n",
        "\nenv:\n  FORCE_JAVASCRIPT_ACTIONS_TO_NODE24: true\n  FAIL_ON: none\n",
      );
      expect(withFailOn).not.toBe(ci);
      expect(envKeepsEveryCheck(withFailOn)).toBe(false);
    });
  });
});

describe("mise.toml", () => {
  test("pins the tools the rehearsal's audit needs: gitleaks and osv-scanner", () => {
    const mise = read("mise.toml");
    expect(mise.slice(mise.indexOf("[tools]"))).toMatch(/^gitleaks = "/mu);
    expect(mise.slice(mise.indexOf("[tools]"))).toMatch(/^osv-scanner = "/mu);
  });
});

describe("phax.json", () => {
  test("the baselines stay protected", () => {
    expect(strings(field(phax, "protectedPaths"))).toContain("*-baseline.json");
  });

  test("the three before-gate steps keep their protected writes", () => {
    expect(writesOf("prune-tsconfig")).toStrictEqual([
      "tsconfig-baseline.json",
      "tsconfig.site-baseline.json",
      "tsconfig.test-baseline.json",
    ]);
    expect(writesOf("prune-lint")).toStrictEqual(["oxlint-baseline.json"]);
    expect(writesOf("prune-dead-code")).toStrictEqual(["knip-baseline.json"]);
  });

  test("every holdline prune of the before-gate steps starts from HEAD", () => {
    const prunes = beforeGate
      .flatMap((step) => commandStrings(field(step, "command")))
      .filter((command) => isPrune(command));
    expect(prunes).toHaveLength(5);
    expect(prunesEndWithBase(prunes)).toBe(true);
  });

  test("the gate's holdline commands are the five the spec names", () => {
    expect(gateHoldline).toStrictEqual([
      "pnpm holdline tsconfig check --base origin/main",
      "pnpm holdline tsconfig check --project tsconfig.test.json --base origin/main",
      "pnpm holdline tsconfig check --project tsconfig.site.json --base origin/main",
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
