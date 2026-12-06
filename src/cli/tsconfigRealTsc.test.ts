// The installed tsc on fixture projects in temporary folders: tsc is run there with an argument list
// and no shell, resolved from holdline's repository as oxlintRealOxlint.test.ts resolves Oxlint.
// These are the contract checks between holdline and the TypeScript it reads: the recorded
// `--showConfig` outputs are what tsc prints, the defaults table is what tsc applies, and a
// configuration weakened beneath another fails when piped from the real tsc.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { tsconfigProjects } from "../contracts/testing/tsconfigProjects.js";
import type { RecordedName } from "../contracts/testing/tsconfigProjects.js";
import { defaultOf, parseVersion } from "../core/tsconfig/strictest.logic.js";
import { baselineOf, tsconfigProject } from "./testing/tsconfigProject.js";

const TSC = path.join(import.meta.dirname, "../../node_modules/.bin/tsc");
const RECORDED = path.join(import.meta.dirname, "../contracts/testing/tsconfigResolved/7.0.2");

/** What the installed tsc writes on stdout in `dir`, run with `args`. */
function tsc(dir: string, args: readonly string[]): string {
  const { stdout, error } = spawnSync(TSC, args, { cwd: dir, encoding: "utf8" });
  if (error !== undefined) {
    throw error;
  }
  return stdout;
}

/** What tsc prints for the configuration `config` of the project holding `files`, as JSON. */
function shownConfig(files: Readonly<Record<string, string>>, config: string): string {
  const project = tsconfigProject({ files, typescript: null, baseline: null });
  try {
    return tsc(project.dir, ["--showConfig", "-p", config]);
  } finally {
    project.remove();
  }
}

const NAMES: readonly RecordedName[] = ["holdlineOwn", "strictest", "weakenedBeneath"];

describe("the recorded tsc 7.0.2 outputs", () => {
  test.each(NAMES)("%s is what the installed tsc prints for its project", (name) => {
    const { files, config } = tsconfigProjects[name];
    const recorded: unknown = JSON.parse(readFileSync(path.join(RECORDED, `${name}.json`), "utf8"));
    expect(JSON.parse(shownConfig(files, config))).toStrictEqual(recorded);
  });

  test("print no member of the strict family when only strict is set", () => {
    const shown: unknown = JSON.parse(
      shownConfig(
        { "tsconfig.json": '{ "compilerOptions": { "strict": true } }' },
        "tsconfig.json",
      ),
    );
    expect(shown).toMatchObject({ compilerOptions: { strict: true } });
    expect(shown).not.toHaveProperty("compilerOptions.strictNullChecks");
  });
});

/** Whether tsc reports `code` on `source` under empty `compilerOptions`. */
function reportsUnderDefaults(source: string, code: string): boolean {
  const project = tsconfigProject({
    files: { "tsconfig.json": '{ "compilerOptions": {} }', "src/index.ts": source },
    typescript: null,
    baseline: null,
  });
  try {
    return tsc(project.dir, ["--noEmit", "-p", "tsconfig.json"]).includes(code);
  } finally {
    project.remove();
  }
}

describe("the defaults the table gives TypeScript 7.0.2", () => {
  const version = parseVersion("7.0.2") ?? { major: 0, minor: 0, patch: 0 };

  test("strict: a parameter without a type fails as the table's default says", () => {
    const fails = reportsUnderDefaults("export function f(a) {\n  return a;\n}\n", "TS7006");
    expect(fails).toBe(defaultOf("strict", version));
  });

  test("noUncheckedSideEffectImports: a missing side-effect import fails as the table says", () => {
    const fails = reportsUnderDefaults(
      'import "./missing.css";\nexport const one = 1;\n',
      "TS2882",
    );
    expect(fails).toBe(defaultOf("noUncheckedSideEffectImports", version));
  });
});

describe("a configuration weakened beneath the strictest one, piped from the installed tsc", () => {
  test("fails under its own name, while the one it extends passes", () => {
    const { files } = tsconfigProjects.weakenedBeneath;
    const project = tsconfigProject({
      files,
      typescript: "7.0.2",
      baseline: baselineOf(["tsconfig.json", "tsconfig.test.json"]),
    });
    try {
      const root = tsc(project.dir, ["--showConfig", "-p", "tsconfig.json"]);
      const beneath = tsc(project.dir, ["--showConfig", "-p", "tsconfig.test.json"]);
      expect(project.holdline(["check"], root)).toMatchObject({ code: 0, stderr: "" });
      expect(project.holdline(["check", "--project", "tsconfig.test.json"], beneath)).toStrictEqual(
        {
          code: 1,
          stdout:
            "✗ looser than the strictest for TypeScript 7.0.2\n  tsconfig.test.json  noUnusedLocals  false  strictest: true\n",
          stderr: "",
        },
      );
    } finally {
      project.remove();
    }
  });
});
