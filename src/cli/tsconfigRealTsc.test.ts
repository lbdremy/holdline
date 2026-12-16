// The installed tsc on fixture projects in temporary folders: tsc is run there with an argument list
// and no shell, resolved from holdline's repository as oxlintRealOxlint.test.ts resolves Oxlint.
// These are the contract checks between holdline and the TypeScript it reads: the recorded
// `--showConfig` outputs are what tsc prints, the defaults table is what tsc applies, a
// configuration weakened beneath another fails when piped from the real tsc, and the pipe guard
// accepts tsc's own output of a file that sets options tsc leaves out or prints computed.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { holdline } from "../contracts/holdline.js";
import { tsconfigProjects } from "../contracts/testing/tsconfigProjects.js";
import type { RecordedName } from "../contracts/testing/tsconfigProjects.js";
import { defaultOf, parseVersion } from "../core/tsconfig/strictest.logic.js";
import {
  baselineOf,
  nothingGrownSinceHead,
  ownBaselineOf,
  passedLine,
  STRICTEST,
  tsconfigProject,
} from "./testing/tsconfigProject.js";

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

describe("init on the spec's commented configuration, piped from the installed tsc", () => {
  const SPEC = [
    "{",
    "  // The project's options.",
    '  "compilerOptions": {',
    '    "strict": true,',
    '    "skipLibCheck": true, // a dependency\'s types fail',
    '    "declaration": true,',
    "  },",
    "}",
    "",
  ].join("\n");

  test("adds the options of the set, then check passes on the installed tsc's output of the result", () => {
    const project = tsconfigProject({
      files: { "tsconfig.json": SPEC, "src/index.ts": "export const one = 1;\n" },
      typescript: "7.0.2",
      baseline: null,
    });
    try {
      const shown = (): string => tsc(project.dir, ["--showConfig", "-p", "tsconfig.json"]);
      expect(project.holdline(["init"], shown())).toMatchObject({ code: 0, stderr: "" });
      const edited = readFileSync(path.join(project.dir, "tsconfig.json"), "utf8");
      expect(edited.startsWith(SPEC.slice(0, SPEC.indexOf("  },")))).toBe(true);
      expect(edited).toContain('    "isolatedDeclarations": true,\n  },\n}\n');
      const ran = project.checkCommitted([], shown());
      expect(ran).toMatchObject({ code: 0, stderr: "" });
      expect(ran.stdout).toBe(passedLine(project, "7.0.2", "1 exception, 1 debt"));
    } finally {
      project.remove();
    }
  });
});

describe("init, commit, an option turned on, prune, then check, piped from the installed tsc", () => {
  test("leaves the project passing, the accepted entry gone", () => {
    const project = tsconfigProject({
      files: {
        "tsconfig.json": '{ "compilerOptions": { "strict": true, "skipLibCheck": true } }\n',
        "src/index.ts": "export const one = 1;\n",
      },
      typescript: "7.0.2",
      baseline: null,
    });
    try {
      const shown = (): string => tsc(project.dir, ["--showConfig", "-p", "tsconfig.json"]);
      const baseline = (): unknown =>
        holdline.parse["tsconfig-baseline"](project.read("tsconfig-baseline.json"));
      expect(project.holdline(["init"], shown())).toMatchObject({ code: 0, stderr: "" });
      expect(baseline()).toMatchObject({
        ok: true,
        value: { entries: [{ option: "skipLibCheck" }] },
      });
      project.commit("init");
      const edited = readFileSync(path.join(project.dir, "tsconfig.json"), "utf8");
      project.write({
        "tsconfig.json": edited.replace('"skipLibCheck": true', '"skipLibCheck": false'),
      });
      const prune = project.holdline(["prune", "--base", "HEAD"], shown());
      expect(prune).toMatchObject({ code: 0, stderr: "" });
      expect(baseline()).toMatchObject({ ok: true, value: { entries: [] } });
      // The pruned file, not committed, checked against the commit it was pruned from.
      const ran = project.holdline(["check", "--base", "HEAD"], shown());
      expect(ran).toMatchObject({ code: 0, stderr: "" });
      expect(ran.stdout).toBe(passedLine(project, "7.0.2", "0 exceptions, 0 debt"));
    } finally {
      project.remove();
    }
  });
});

describe("a configuration weakened beneath the strictest one, piped from the installed tsc", () => {
  test("fails under its own name, while the one it extends passes", () => {
    const { files } = tsconfigProjects.weakenedBeneath;
    const project = tsconfigProject({
      files: { ...files, "tsconfig.test-baseline.json": ownBaselineOf("tsconfig.test.json") },
      typescript: "7.0.2",
      baseline: baselineOf(["tsconfig.json"]),
    });
    try {
      const root = tsc(project.dir, ["--showConfig", "-p", "tsconfig.json"]);
      const beneath = tsc(project.dir, ["--showConfig", "-p", "tsconfig.test.json"]);
      expect(project.checkCommitted([], root)).toMatchObject({ code: 0, stderr: "" });
      expect(project.checkCommitted(["--project", "tsconfig.test.json"], beneath)).toStrictEqual({
        code: 1,
        stdout: `✗ looser than the strictest for TypeScript 7.0.2\n  tsconfig.test.json  noUnusedLocals  false  strictest: true\n${nothingGrownSinceHead(project)}\n`,
        stderr: "",
      });
    } finally {
      project.remove();
    }
  });
});

describe("the pipe guard on the installed tsc's own output", () => {
  test("accepts a file that sets options tsc leaves out or prints computed", () => {
    const options = {
      ...STRICTEST,
      noErrorTruncation: true,
      pretty: false,
      preserveConstEnums: false,
    };
    const project = tsconfigProject({
      files: {
        "tsconfig.json": `${JSON.stringify({ compilerOptions: options }, null, 2)}\n`,
        "src/index.ts": "export const one = 1;\n",
      },
      typescript: "7.0.2",
      baseline: baselineOf(["tsconfig.json"]),
    });
    try {
      const shown = tsc(project.dir, ["--showConfig", "-p", "tsconfig.json"]);
      const ran = project.checkCommitted([], shown);
      expect(ran).toMatchObject({ code: 0, stderr: "" });
      expect(ran.stdout).toBe(passedLine(project, "7.0.2", "0 exceptions, 0 debt"));
    } finally {
      project.remove();
    }
  });
});
