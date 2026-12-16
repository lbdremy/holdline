// What the process tests of `holdline tsconfig prune` share: the spec's project, its two
// configurations each in its own baseline file with its accepted options, committed; and
// `--base HEAD`, the base a `prune` starts from unless a test names another.
import { entry, ownBaselineOf, projectWith, STRICTEST } from "./tsconfigProject.js";
import type { TsconfigProject } from "./tsconfigProject.js";

/** `--base HEAD`, the base a `prune` starts from unless the test names another. */
export const HEAD = ["--base", "HEAD"];

/** The spec's project: `skipLibCheck` and `isolatedDeclarations` accepted for tsconfig.json,
 *  `skipLibCheck` for tsconfig.test.json. The options are at their strictest but
 *  `erasableSyntaxOnly` and `isolatedDeclarations`. */
export const OPTIONS = { ...STRICTEST, erasableSyntaxOnly: false, isolatedDeclarations: false };
const ROOT_BASELINE = ownBaselineOf("tsconfig.json", [
  entry("isolatedDeclarations", "Declarations are inferred."),
  entry("skipLibCheck", "A dependency's types fail."),
]);

/** tsconfig.test.json's own file, which a prune of tsconfig.json never writes. */
export const TEST_BASELINE = ownBaselineOf("tsconfig.test.json", [
  entry("skipLibCheck", "The tests import untyped code."),
]);

/** A committed project for `options`, with tsconfig.json's baseline file `baseline` committed
 *  (`null`: none), a tsconfig.test.json that extends tsconfig.json and its own file. */
export function committedProject(
  options: Readonly<Record<string, boolean>>,
  baseline: string | null = ROOT_BASELINE,
): TsconfigProject {
  const project = projectWith(options, { baseline });
  project.write({
    "tsconfig.test.json": '{ "extends": "./tsconfig.json" }\n',
    "tsconfig.test-baseline.json": TEST_BASELINE,
  });
  project.commit();
  return project;
}
