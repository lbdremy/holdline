// Each configuration's baseline file, named after it (`tsconfig.test.json` →
// `tsconfig.test-baseline.json`), and how a configuration is read in one state: its own file. A
// legacy `tsconfig-baseline.json`, the file holdline 0.2.0 wrote for every configuration at once,
// is read as the configuration's slice from a base alone (`readBaseBaseline`). A command refuses
// one in the state it starts from, the working copy or HEAD, with the refusals here, before it
// reads that state (`readStartingBaseline`). A configuration read is projected into the model the
// comparisons use, `{ configs: [project], entries }`, so that they run unchanged. It also holds the
// rule a `--project` path follows, so that its file stays under the folder holdline runs in.
import { holdline } from "../../contracts/holdline.js";
import { SPLIT_COMMAND } from "../../contracts/tsconfigBaseline.js";
import type { Refusal } from "./answer.logic.js";
import { orderedEntries, readBaselineFile } from "./baseline.logic.js";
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
 *  refuses an unreadable one (both reads below do, in every state). */
export function isLegacy(rootText: string | null): boolean {
  if (rootText === null) {
    return false;
  }
  const read = holdline.parse["tsconfig-baseline"](rootText);
  return read.ok && "configs" in read.value;
}

/** The refusal of a working copy whose `tsconfig-baseline.json` is a legacy baseline (`isLegacy`):
 *  `init` and `check` refuse it before any other baseline refusal. */
export const LEGACY_REFUSAL: Refusal = {
  reason: "legacy-baseline",
  message: `${LEGACY_FILE} holds configurations other than tsconfig.json alone, as holdline 0.2.0 wrote it: split it once with \`${SPLIT_COMMAND}\`, then commit the split.`,
};

/** The refusal of a legacy `tsconfig-baseline.json` committed at `ref`, for a `command` that starts
 *  from it. */
export const legacyRefusalAt = (ref: string, command: "raise" | "prune"): Refusal => ({
  reason: "legacy-baseline",
  message: `${LEGACY_FILE} at \`${ref}\` holds configurations other than tsconfig.json alone: split it once with \`${SPLIT_COMMAND}\` and commit the split, then ${command}.`,
});

/** Why the `--project` path `project` cannot name a configuration (a sentence naming `project`), or
 *  `null` when it can: the path must end with `.json` and stay under the folder holdline runs in,
 *  so it is neither absolute (a leading `/`, `\` read as `/`, or a drive such as `C:`) nor holds a
 *  `..` segment. Its baseline file, named after it, then stays under that folder too. */
export function unnamedProject(project: string): string | null {
  const path = project.replaceAll("\\", "/");
  if (path.startsWith("/") || /^[A-Za-z]:/u.test(path)) {
    return `${project} is absolute: give the configuration's path from the folder holdline runs in`;
  }
  if (path.split("/").includes("..")) {
    return `${project} leaves the folder holdline runs in: give the configuration's path under it, with no .. segment`;
  }
  if (!path.endsWith(JSON_SUFFIX)) {
    return `${project} names no .json file: give the configuration's file, for example tsconfig.test.json`;
  }
  return null;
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
 *  otherwise. A configuration it names is read as the baseline files name it (`posixPath`), as
 *  `project` is, and its entries are given that name. */
function sliceOf(baseline: TsconfigBaseline, project: string): ConfigBaselineRead {
  if (!baseline.configs.some((config) => posixPath(config) === project)) {
    return { kind: "not-held" };
  }
  return {
    kind: "held",
    baseline: {
      configs: [project],
      entries: orderedEntries(
        baseline.entries
          .filter(({ config }) => posixPath(config) === project)
          .map(({ option, reason }) => ({ config: project, option, reason })),
      ),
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

/** Reads `project` in one state from `texts`; `at` follows each file a refusal names. Its own
 *  file, present, must name it: one naming another configuration, or a legacy file, is refused
 *  `not-listed`, except that with `sliced` a legacy root is read as its slice, whether it is the
 *  configuration's own file or stands beside a missing one. A root beside a missing own file that
 *  cannot be read is refused `baseline-unreadable`. Otherwise it is not held. */
function readState(
  project: string,
  texts: StateTexts,
  { at, sliced }: Readonly<{ at: string; sliced: boolean }>,
): ConfigBaselineRead {
  const file = baselineFileFor(project);
  const own = file === LEGACY_FILE ? texts.root : texts.own;
  if (own !== null) {
    const named = namedIn(file, at);
    const read = readBaselineFile(own, named);
    if (!read.ok) {
      return { kind: "refused", refusal: read.refusal };
    }
    return sliced && read.file.kind === "legacy" && file === LEGACY_FILE
      ? sliceOf(read.file.baseline, project)
      : ownRead(read.file, project, named);
  }
  const { root: rootText } = texts;
  if (file === LEGACY_FILE || rootText === null) {
    return { kind: "not-held" };
  }
  const root = readBaselineFile(rootText, namedIn(LEGACY_FILE, at));
  if (root.ok) {
    return sliced && root.file.kind === "legacy"
      ? sliceOf(root.file.baseline, project)
      : { kind: "not-held" };
  }
  // An unreadable root may be a legacy baseline holding the configuration: refused, never read as
  // not held. Two entries for an option in tsconfig.json's own file are that file's refusal alone.
  return root.refusal.reason === "baseline-unreadable" || isLegacy(rootText)
    ? { kind: "refused", refusal: root.refusal }
    : { kind: "not-held" };
}

/** Reads `project` in a state a command starts from, the working copy (`at` is `""`) or HEAD,
 *  whose legacy root the command has already refused (`isLegacy`): no slice is taken. */
export const readStartingBaseline = (
  project: string,
  texts: StateTexts,
  at = "",
): ConfigBaselineRead => readState(project, texts, { at, sliced: false });

/** Reads `project` at the base `ref`, where a legacy root is read as the configuration's slice. */
export const readBaseBaseline = (
  project: string,
  texts: StateTexts,
  ref: string,
): ConfigBaselineRead => readState(project, texts, { at: ` at \`${ref}\``, sliced: true });
