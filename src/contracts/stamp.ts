// The stamp of a written file: the `$schema` URL that names its format and the holdline release at
// which that format took its shape (spec §5.2). unpkg serves the URL from the published package, so
// an editor opens the file with its JSON Schema. A stamp is X.Y.Z, with no pre-release suffix, and,
// as in semver, no part has a leading zero: one text per stamp, so 0.03.0 is no stamp, not 0.3.0.

// Transitional: the unscoped `holdline@` is still read, so that `check --base origin/main` reads the
// baselines `main` committed before the rename (npm-release, the package's scope). The next change drops
// `(?:@lbdremy\/)?` for `@lbdremy\/`, and a file stamped with the unscoped name is refused (spec §5.9).
const STAMP_URL =
  /^https:\/\/unpkg\.com\/(?:@lbdremy\/)?holdline@(?<stamp>(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))\/json\/(?<format>[a-z][a-z0-9-]*)\.schema\.json$/u;

const STAMP = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u;

/** A format's name: lower case, a letter first, words joined by `-`. */
const FORMAT_NAME = /^[a-z][a-z0-9-]*$/u;

/** What a stamp URL names. */
export interface StampReading {
  readonly format: string;
  readonly stamp: string;
}

/** The stamp URL of `format` at `stamp`. */
export function stampUrl(format: string, stamp: string): string {
  return `https://unpkg.com/@lbdremy/holdline@${stamp}/json/${format}.schema.json`;
}

/** The format and stamp a stamp URL names, or `null` when `text` is not a holdline stamp URL. */
export function readStampUrl(text: string): StampReading | null {
  const groups = STAMP_URL.exec(text)?.groups;
  const format = groups?.["format"];
  const stamp = groups?.["stamp"];
  return format === undefined || stamp === undefined ? null : { format, stamp };
}

/** Whether `text` is a stamp: X.Y.Z, each part decimal digits with no leading zero. */
export function isStamp(text: string): boolean {
  return STAMP.test(text);
}

/** Whether `text` is a format's name as a stamp URL carries it. */
export function isFormatName(text: string): boolean {
  return FORMAT_NAME.test(text);
}

/** Orders two stamps by X.Y.Z precedence, each part a number (0.10.0 is above 0.9.0): negative
 *  when `a` is below `b`, zero when equal, positive when above. */
export function compareStamps(a: string, b: string): number {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (const [index, part] of left.entries()) {
    const difference = part - (right[index] ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }
  return 0;
}
