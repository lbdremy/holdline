// How the end-to-end tests of the tsconfig commands call holdline in a fixture project of
// tsconfigProject.ts: projects removed after each test, a project committed with `origin/main`
// pointed at that commit, and one command run for a configuration with its options piped.
import { afterEach } from "vitest";
import { hashOf, pointOriginMainAt } from "../../adapters/testing/fixtureRepository.js";
import type { Ran } from "./runHoldline.js";
import { resolvedOf, STRICTEST } from "./tsconfigProject.js";
import type { TsconfigProject } from "./tsconfigProject.js";

/** The configuration a call names unless it says otherwise. */
const ROOT = "tsconfig.json";

/** Every option at its strictest but `skipLibCheck`, set looser. */
export const LOOSE: Readonly<Record<string, boolean>> = { ...STRICTEST, skipLibCheck: true };

/** `kept`, which returns a project and removes it after the test that made it: call it once, at
 *  the top of a test file, so that its `afterEach` covers every test of the file. */
export function removedAfterEach(): (project: TsconfigProject) => TsconfigProject {
  const projects: TsconfigProject[] = [];
  afterEach(() => {
    for (const project of projects.splice(0)) {
      project.remove();
    }
  });
  return (project) => {
    projects.push(project);
    return project;
  };
}

/** How a test runs a command: the configuration named (tsconfig.json unless given), the options
 *  piped (`LOOSE` unless given), and further flags. */
export interface Call {
  readonly config?: string;
  readonly options?: Readonly<Record<string, boolean>>;
  readonly args?: readonly string[];
}

/** `command` of `config` in `project`, piping `options` resolved, with `args` after `--project`. */
export const run = (
  project: TsconfigProject,
  command: string,
  { config = ROOT, options = LOOSE, args = [] }: Call = {},
): Ran => project.holdline([command, "--project", config, ...args], resolvedOf(options));

/** Commits the project and points `origin/main` at that commit; answers its short hash. */
export function based(project: TsconfigProject): string {
  project.commit();
  pointOriginMainAt(project.dir);
  return hashOf(project.dir, "origin/main").slice(0, 7);
}
