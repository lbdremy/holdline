// holdline counts what the type-escapes plugin reports like any rule's: the installed Oxlint loads
// the plugin from its absolute source path, so the plugin's own file is no part of a fixture's lint,
// and its report is piped into `holdline oxlint check` and `raise`.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { fixtureRepository, pointOriginMainAt } from "../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import { runHoldline } from "./testing/runHoldline.js";
import type { Ran } from "./testing/runHoldline.js";
import { RULES } from "./testing/typeEscapes/samples.js";

const OXLINT = fileURLToPath(new URL("../../node_modules/.bin/oxlint", import.meta.url));
const PLUGIN = fileURLToPath(new URL("typeEscapes.composition.ts", import.meta.url));
const BASELINE = "oxlint-baseline.json";

const OXLINTRC = JSON.stringify({
  jsPlugins: [PLUGIN],
  rules: Object.fromEntries(RULES.map(({ rule }) => [`type-escapes/${rule}`, "error"])),
});

const EMPTY = holdline.write("oxlint-baseline", { entries: [] });

const predicate = (name: string): string =>
  `export const ${name} = (value: unknown): value is string => typeof value === "string";\n`;

let repository: FixtureRepository;

beforeEach(() => {
  repository = fixtureRepository();
  repository.write({ ".oxlintrc.json": OXLINTRC, [BASELINE]: EMPTY });
  repository.commit();
  pointOriginMainAt(repository.dir);
});

afterEach(() => {
  repository.remove();
});

/** `holdline oxlint <args>` on what the installed Oxlint writes in the repository. */
function holdlineOxlint(args: readonly string[]): Ran {
  const { stdout, error } = spawnSync(OXLINT, ["-f", "json", "."], {
    cwd: repository.dir,
    encoding: "utf8",
  });
  if (error !== undefined) {
    throw error;
  }
  return runHoldline(["oxlint", ...args], { cwd: repository.dir, input: stdout });
}

const check = (): Ran => holdlineOxlint(["check", "--base", "origin/main"]);

describe("ac-check-past: a plugin's diagnostic past the baseline", () => {
  test("fails the check, named as type-escapes/<rule>", () => {
    repository.write({ "src/core/parse.ts": predicate("isText") });
    const ran = check();
    expect(ran.code).toBe(1);
    expect(ran.stdout).toContain(
      "✗ past the baseline\n  src/core/parse.ts  type-escapes/no-type-predicate  diagnostic  0 → 1\n",
    );
  });
});

describe("ac-directive-counted: a directive naming a plugin's rule", () => {
  test("fails the check as that rule's, of kind line", () => {
    repository.write({
      "src/core/parse.ts":
        "// oxlint-disable-next-line type-escapes/no-ambient-value\nexport declare const version: string;\n",
    });
    const ran = check();
    expect(ran.code).toBe(1);
    expect(ran.stdout).toContain(
      "✗ past the baseline\n  src/core/parse.ts  type-escapes/no-ambient-value  line  0 → 1\n",
    );
  });
});

describe("ac-raise: a plugin's diagnostics raised", () => {
  test("are one entry of their file and rule, with their count and the given reason", () => {
    repository.write({ "src/a.ts": `${predicate("isText")}${predicate("isName")}` });
    const reason = "Turned on 2026-12; cleared module by module.";
    expect(holdlineOxlint(["raise", "--reason", reason])).toMatchObject({ code: 0, stderr: "" });
    expect(repository.read(BASELINE)).toBe(
      holdline.write("oxlint-baseline", {
        entries: [
          {
            file: "src/a.ts",
            rule: "type-escapes/no-type-predicate",
            kind: "diagnostic",
            count: 2,
            reason,
          },
        ],
      }),
    );
  });
});
