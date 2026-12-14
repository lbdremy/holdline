import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

// Every file that holds a check holdline's code answers to. Each must exist and be a protected path
// of phax.json, so that no phase can loosen a check to pass it.
const guardrails = [
  ".gitleaks.toml",
  ".github/dependabot.yml",
  ".github/rulesets/main.json",
  ".github/workflows/ci.yml",
  ".github/workflows/scorecard.yml",
  ".github/workflows/security.yml",
  ".oxfmtrc.json",
  ".oxlintrc.json",
  "knip.json",
  "mise.lock",
  "mise.toml",
  "scripts/security/run-audit.sh",
  "guardrails.test.ts",
  "history.lock.json",
  "src/contracts/frozen/check-answer/v0.1.0.ts",
  "src/contracts/frozen/knip-answer/v0.1.0.ts",
  "src/contracts/frozen/knip-baseline/v0.1.0.ts",
  "src/contracts/frozen/knip-report/v0.1.0.ts",
  "src/contracts/frozen/oxlint-baseline/v0.1.0.ts",
  "src/contracts/frozen/tsconfig-answer/v0.1.0.ts",
  "src/contracts/frozen/tsconfig-baseline/v0.1.0.ts",
  "src/contracts/history.modules.test.ts",
  "src/contracts/history.test.ts",
  "src/contracts/testing/fixtureModules.ts",
  "src/contracts/testing/history.ts",
  "standard/steme.standard.json",
  "steme.package.json",
  "steme.workspace.json",
  "tsconfig.build.json",
  "tsconfig.json",
  "tsconfig.test.json",
  "tsconfig.site.json",
  "vitest.config.ts",
  "wirings.test.ts",
  "release.test.ts",
  ".github/workflows/release.yml",
  ".github/workflows/docs-deploy.yml",
];

const root = new URL("./", import.meta.url);

function protectedPaths(): readonly string[] {
  const config: unknown = JSON.parse(readFileSync(new URL("phax.json", root), "utf8"));
  if (typeof config !== "object" || config === null || !("protectedPaths" in config)) {
    throw new TypeError("phax.json has no protectedPaths");
  }
  const paths: unknown = config.protectedPaths;
  if (!Array.isArray(paths)) {
    throw new TypeError("phax.json's protectedPaths is not a list");
  }
  return paths.flatMap((entry: unknown) => (typeof entry === "string" ? [entry] : []));
}

describe("the guardrails", () => {
  const globs = protectedPaths();

  test.each(guardrails)("%s exists", (file) => {
    expect(existsSync(new URL(file, root))).toBe(true);
  });

  test.each(guardrails)("%s is a protected path", (file) => {
    expect(globs.some((glob) => path.matchesGlob(file, glob))).toBe(true);
  });
});
