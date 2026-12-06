// The strictest set of compiler options, as data in the spec's order (§6): each option with its
// strictest value, the TypeScript release it is asked from, whether it is a member of the `strict`
// family, and whether it is asked only of a configuration that emits declarations. Beside it,
// TypeScript's default per option and release, which an option the configuration does not set
// takes; and the versions the set is chosen for. holdline ships the set of TypeScript 7.0 as its
// newest: a newer release is held to it, and the answer says so.

/** A TypeScript version, by its three numbers; a `-prerelease` suffix is compared on them. */
export interface Version {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
}

/** One option of the strictest set. `since` is the release it is asked from, `null` for always. */
export interface Row {
  readonly option: string;
  readonly strictest: boolean;
  readonly since: Version | null;
  readonly family: boolean;
  readonly declarationsOnly: boolean;
}

const release = (major: number, minor: number): Version => ({ major, minor, patch: 0 });

/** A row asked of every configuration, outside the `strict` family. */
const row = (option: string, strictest: boolean, since: Version | null): Row => ({
  option,
  strictest,
  since,
  family: false,
  declarationsOnly: false,
});

/** A member of the `strict` family: strictest at `true`. */
const member = (option: string, since: Version | null): Row => ({
  ...row(option, true, since),
  family: true,
});

/** The strictest set, in the spec's order. The releases are TypeScript's release notes'. */
export const STRICTEST_SET: readonly Row[] = [
  member("noImplicitAny", null),
  member("strictNullChecks", null),
  member("strictFunctionTypes", null),
  member("strictBindCallApply", null),
  member("strictPropertyInitialization", null),
  member("strictBuiltinIteratorReturn", release(5, 6)),
  member("useUnknownInCatchVariables", release(4, 4)),
  member("alwaysStrict", null),
  row("noUncheckedIndexedAccess", true, release(4, 1)),
  row("exactOptionalPropertyTypes", true, release(4, 4)),
  row("noPropertyAccessFromIndexSignature", true, release(4, 2)),
  row("noImplicitOverride", true, release(4, 3)),
  row("noImplicitReturns", true, null),
  row("noFallthroughCasesInSwitch", true, null),
  row("noUnusedLocals", true, null),
  row("noUnusedParameters", true, null),
  row("allowUnreachableCode", false, null),
  row("allowUnusedLabels", false, null),
  row("verbatimModuleSyntax", true, release(5, 0)),
  row("isolatedModules", true, null),
  row("erasableSyntaxOnly", true, release(5, 8)),
  row("noUncheckedSideEffectImports", true, release(5, 6)),
  row("forceConsistentCasingInFileNames", true, null),
  row("skipLibCheck", false, null),
  { ...row("isolatedDeclarations", true, release(5, 5)), declarationsOnly: true },
];

/** A default from a release on: the value TypeScript gives an option the configuration does not
 *  set, `null` when it gives none that is a boolean. */
interface Default {
  readonly since: Version | null;
  readonly value: boolean | null;
}

/** TypeScript's defaults that are not `false`, each from the release that set it, the latest
 *  last. Every other option of the set defaults to `false`. A member of the `strict` family takes
 *  `strict`'s value instead (effective.logic.ts). */
const DEFAULTS: ReadonlyMap<string, readonly Default[]> = new Map([
  // TypeScript 6.0 turned `strict` on by default; the installed tsc 7.0.2 applies it
  // (tsconfigRealTsc.test.ts). Before 6.0 it was off.
  ["strict", [{ since: release(6, 0), value: true }]],
  // TypeScript 6.0 checks side-effect imports by default; the installed tsc 7.0.2 applies it
  // (tsconfigRealTsc.test.ts). Before 6.0 it was off.
  ["noUncheckedSideEffectImports", [{ since: release(6, 0), value: true }]],
  // TypeScript 5.0 turned `forceConsistentCasingInFileNames` on by default.
  ["forceConsistentCasingInFileNames", [{ since: release(5, 0), value: true }]],
  // Always: unset, unreachable code is reported as a suggestion, neither allowed nor an error.
  ["allowUnreachableCode", [{ since: null, value: null }]],
  // Always: unset, unused labels are reported as a suggestion, neither allowed nor an error.
  ["allowUnusedLabels", [{ since: null, value: null }]],
]);

/** The newest set holdline ships: TypeScript 7.0's, by its release and as a version. */
export const NEWEST_SET = "7.0";
export const NEWEST = release(7, 0);

const VERSION =
  /^(?<major>0|[1-9]\d*)\.(?<minor>0|[1-9]\d*)\.(?<patch>0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/u;

/** The version `text` spells as `X.Y.Z`, with an optional `-suffix`; `undefined` for any other. */
export function parseVersion(text: string): Version | undefined {
  const groups = VERSION.exec(text)?.groups;
  if (groups === undefined) {
    return undefined;
  }
  const { major = "", minor = "", patch = "" } = groups;
  return { major: Number(major), minor: Number(minor), patch: Number(patch) };
}

/** Which of two versions comes first, on their numbers. */
function compareVersions(a: Version, b: Version): number {
  return a.major - b.major || a.minor - b.minor || a.patch - b.patch;
}

/** Whether `version` is newer than the newest set holdline ships: a release above 7.0. */
export const isNewerThanNewest = (version: Version): boolean =>
  compareVersions({ ...version, patch: 0 }, NEWEST) > 0;

/** The version a set and its defaults are chosen at: `version`, or 7.0 for a newer one. */
const heldAt = (version: Version): Version => (isNewerThanNewest(version) ? NEWEST : version);

/** Whether `version` has reached `since` (`null`: always). */
const reached = (version: Version, since: Version | null): boolean =>
  since === null || compareVersions(heldAt(version), since) >= 0;

/** The strictest set of `version`, `isolatedDeclarations` only where declarations are emitted. */
export function setFor(version: Version, emitsDeclarations: boolean): readonly Row[] {
  return STRICTEST_SET.filter(
    ({ since, declarationsOnly }) =>
      reached(version, since) && (emitsDeclarations || !declarationsOnly),
  );
}

/** TypeScript `version`'s default for `option`, `strict` included: `null` when it gives none that
 *  is a boolean, `false` for an option it does not list. */
export function defaultOf(option: string, version: Version): boolean | null {
  const applying = (DEFAULTS.get(option) ?? []).filter(({ since }) => reached(version, since));
  const latest = applying.at(-1);
  return latest === undefined ? false : latest.value;
}
