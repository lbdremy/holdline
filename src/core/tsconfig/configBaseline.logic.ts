// Each configuration's baseline file, named after it (`tsconfig.test.json` →
// `tsconfig.test-baseline.json`), and how a configuration is read in one state, a commit or the
// working copy: its own file, or its slice of a legacy `tsconfig-baseline.json`, the file holdline
// 0.2.0 wrote for every configuration at once. Reading a legacy root file as a slice is the shipped
// behaviour at a base. Elsewhere it is transitional: the working copy for `check`, until the
// `legacy-baseline` refusal replaces it in phase-07. A configuration read is projected into the
// model the comparisons use, `{ configs: [project], entries }`, so that they run unchanged.
import { holdline } from "../../contracts/holdline.js";
import type { Refusal } from "./answer.logic.js";
import { readBaselineFile } from "./baseline.logic.js";
import type { BaselineFile, TsconfigBaseline } from "./baseline.logic.js";

/** The file holdline 0.2.0 wrote every configuration in, and tsconfig.json's own file. */
export const LEGACY_FILE = "tsconfig-baseline.json";

/** A configuration's path as the baseline files name it: a POSIX path from the project's root, `\`
 *  read as `/`, without `.` segments or repeated `/` (`./tsconfig.test.json` is
 *  `tsconfig.test.json`). */
export function posixPath(project: string): string {
  const segments = project.replaceAll("\\", "/").split("/");
  return segments
    .filter((segment, index) => segment !== "." && (segment !== "" || index === 0))
    .join("/");
}

const JSON_SUFFIX = ".json";

/** The baseline file of the configuration `project`: its path with the final `.json` replaced by
 *  `-baseline.json`, or `-baseline.json` appended when it has none. */
export function baselineFileFor(project: string): string {
  const path = posixPath(project);
  const stem = path.endsWith(JSON_SUFFIX) ? path.slice(0, -JSON_SUFFIX.length) : path;
  return `${stem}-baseline.json`;
}

/** Whether the root `tsconfig-baseline.json`'s text `rootText` is a legacy baseline: a 0.1.0 file
 *  listing anything but tsconfig.json alone. A missing or unreadable file is not; whoever reads it
 *  as its own file refuses it. */
export function isLegacy(rootText: string | null): boolean {
  if (rootText === null) {
    return false;
  }
  const read = holdline.parse["tsconfig-baseline"](rootText);
  return read.ok && "configs" in read.value;
}

/** A configuration as one state holds it: held, with its projection; not held; or refused. */
type ConfigBaselineRead =
  | { readonly kind: "held"; readonly baseline: TsconfigBaseline }
  | { readonly kind: "not-held" }
  | { readonly kind: "refused"; readonly refusal: Refusal };

/** The texts of one state the read needs: the configuration's own file and the root
 *  `tsconfig-baseline.json` (`null`: none). For tsconfig.json both are the same file. */
export interface StateTexts {
  readonly own: string | null;
  readonly root: string | null;
}

/** How a refusal names a file of the state: `<file>`, then `at` (for example `` at `main` ``). */
const namedIn = (file: string, at: string): string => `${file}${at}`;

/** `project`'s slice of the legacy `baseline`: held with its entries when listed, not held
 *  otherwise. */
function sliceOf(baseline: TsconfigBaseline, project: string): ConfigBaselineRead {
  if (!baseline.configs.includes(project)) {
    return { kind: "not-held" };
  }
  return {
    kind: "held",
    baseline: {
      configs: [project],
      entries: baseline.entries.filter(({ config }) => config === project),
    },
  };
}

/** The refusal of the file `file` naming `names` instead of `project` alone. */
const foreign = (file: string, names: string, project: string): ConfigBaselineRead => ({
  kind: "refused",
  refusal: {
    reason: "not-listed",
    message: `${file} names ${names}, not ${project}: each configuration's baseline file names its own configuration.`,
  },
});

/** What the configurations a legacy file lists are called in a refusal. */
const severalOf = (configs: readonly string[]): string =>
  configs.length === 0 ? "no configuration" : `several configurations (${configs.join(", ")})`;

/** `project` read from its own file, other than a legacy root, read as `read` and named `named`:
 *  held when the file names it alone, refused otherwise. */
function ownRead(read: BaselineFile, project: string, named: string): ConfigBaselineRead {
  if (read.kind === "legacy") {
    return foreign(named, severalOf(read.baseline.configs), project);
  }
  return read.config === project
    ? { kind: "held", baseline: read.baseline }
    : foreign(named, read.config, project);
}

/** Reads `project` in one state from `texts`; `at` follows each file a refusal names (`""` for the
 *  working copy). Its own file, present, must name it: one naming another configuration, or a
 *  legacy file other than the root, is refused `not-listed`. A legacy root is read as its slice,
 *  whether it is the configuration's own file or stands beside a missing one. Otherwise it is not
 *  held. */
export function readConfigBaseline(
  project: string,
  texts: StateTexts,
  at = "",
): ConfigBaselineRead {
  const file = baselineFileFor(project);
  const own = file === LEGACY_FILE ? texts.root : texts.own;
  if (own !== null) {
    const named = namedIn(file, at);
    const read = readBaselineFile(own, named);
    if (!read.ok) {
      return { kind: "refused", refusal: read.refusal };
    }
    return read.file.kind === "legacy" && file === LEGACY_FILE
      ? sliceOf(read.file.baseline, project)
      : ownRead(read.file, project, named);
  }
  const { root: rootText } = texts;
  if (file === LEGACY_FILE || rootText === null || !isLegacy(rootText)) {
    return { kind: "not-held" };
  }
  const root = readBaselineFile(rootText, namedIn(LEGACY_FILE, at));
  return root.ok
    ? sliceOf(root.file.baseline, project)
    : { kind: "refused", refusal: root.refusal };
}
