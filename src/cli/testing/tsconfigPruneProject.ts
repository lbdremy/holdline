// What the process tests of `holdline tsconfig prune` share: the spec's project, its two
// configurations listed with their accepted options, committed; and `--base HEAD`, the base a
// `prune` starts from unless a test names another.
import { baselineOf, entry, projectWith, STRICTEST } from "./tsconfigProject.js";
import type { TsconfigProject } from "./tsconfigProject.js";

/** `--base HEAD`, the base a `prune` starts from unless the test names another. */
export const HEAD = ["--base", "HEAD"];

/** The spec's project: both configurations listed, `skipLibCheck` and `isolatedDeclarations`
 *  accepted for tsconfig.json, `skipLibCheck` for tsconfig.test.json. The options are at their
 *  strictest but `erasableSyntaxOnly` and `isolatedDeclarations`. */
export const OPTIONS = { ...STRICTEST, erasableSyntaxOnly: false, isolatedDeclarations: false };
const TWO = baselineOf(
  ["tsconfig.json", "tsconfig.test.json"],
  [
    entry("skipLibCheck", "A dependency's types fail."),
    entry("isolatedDeclarations", "Declarations are inferred."),
    entry("skipLibCheck", "The tests import untyped code.", "tsconfig.test.json"),
  ],
);

/** A committed project for `options`, with the baseline `baseline` committed and a
 *  tsconfig.test.json that extends tsconfig.json. */
export function committedProject(
  options: Readonly<Record<string, boolean>>,
  baseline: string | null = TWO,
): TsconfigProject {
  const project = projectWith(options, { baseline });
  project.write({ "tsconfig.test.json": '{ "extends": "./tsconfig.json" }\n' });
  project.commit();
  return project;
}
