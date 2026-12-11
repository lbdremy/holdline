// What the process tests of `holdline tsconfig raise` share: a project whose HEAD lists two
// configurations, a resolved tsconfig.json that went past its entries (one option added, one entry
// no longer needed), the baselines and lines a raise of it gives.
import { baselineOf, entry, projectWith, resolvedOf, STRICTEST } from "./tsconfigProject.js";
import type { TsconfigProject } from "./tsconfigProject.js";

export const BASELINE = "tsconfig-baseline.json";

const OPTIONS = { ...STRICTEST, skipLibCheck: true, erasableSyntaxOnly: false };

/** tsconfig.json as `tsc --showConfig` resolves it. */
export const RESOLVED = resolvedOf(OPTIONS);

const CONFIGS = ["tsconfig.json", "tsconfig.test.json"];

const KEPT = [
  entry("isolatedDeclarations", "Declarations are inferred."),
  entry("skipLibCheck", "A dependency's types fail."),
];

const OTHER = entry("skipLibCheck", "The tests import untyped code.", "tsconfig.test.json");

export const HEAD_BASELINE = baselineOf(CONFIGS, [...KEPT, OTHER]);

/** The raise of HEAD's baseline, the added entry of reason `reason`. */
export const raisedWith = (reason: string): string =>
  baselineOf(CONFIGS, [entry("erasableSyntaxOnly", reason), ...KEPT, OTHER]);

/** The raise of HEAD's baseline without `--reason`. */
export const RAISED = raisedWith("debt");

export const COMMIT_LINE =
  "  git commit -m 'chore(tsconfig): raise tsconfig-baseline.json, 1 added' -- tsconfig-baseline.json";

export const WARNING = "! no longer needed, kept: `prune` drops them once the raise is on the base";

/** The project, its HEAD's baseline written and not yet committed; the caller removes it. */
export function raiseProject(): TsconfigProject {
  const project = projectWith(OPTIONS, { baseline: HEAD_BASELINE });
  project.write({ "tsconfig.test.json": '{ "extends": "./tsconfig.json" }\n' });
  return project;
}
