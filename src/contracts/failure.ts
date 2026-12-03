// What a parse function answers when it cannot read a document: a value, never an exception, with
// one of six kinds that stay the same in every release (spec §6), a message, and the facts its kind
// names.

/** The six kinds of failure, in the order a written document is read. */
export const failureKinds = [
  "not-json",
  "unstamped",
  "unknown-format",
  "unknown-stamp",
  "newer-release",
  "invalid",
] as const;

export type FailureKind = (typeof failureKinds)[number];

/** The text is not JSON. */
export interface NotJson {
  readonly kind: "not-json";
  readonly message: string;
}

/** A written format's document that is not a JSON object with a `$schema`; `found` is `null`. */
export interface Unstamped {
  readonly kind: "unstamped";
  readonly message: string;
  readonly found: null;
}

/** A `$schema` that is not the stamp URL of a format this holdline reads there; `found` is the
 *  `$schema` read, as it is when a string, as JSON otherwise. */
export interface UnknownFormat {
  readonly kind: "unknown-format";
  readonly message: string;
  readonly found: string;
}

/** A stamp not above the format's current stamp that names none of its shapes. */
export interface UnknownStamp {
  readonly kind: "unknown-stamp";
  readonly message: string;
  readonly format: string;
  readonly stamp: string;
}

/** A stamp above the format's current stamp: a later holdline wrote it. */
export interface NewerRelease {
  readonly kind: "newer-release";
  readonly message: string;
  readonly format: string;
  readonly stamp: string;
  readonly current: string;
}

/** A document that does not match the shape its format and stamp name: `path` is the first field
 *  that does not match (`entries[1].file`, `""` for the document itself), `expected` what it must
 *  be. */
export interface Invalid {
  readonly kind: "invalid";
  readonly message: string;
  readonly path: string;
  readonly expected: string;
}

export type Failure = NotJson | Unstamped | UnknownFormat | UnknownStamp | NewerRelease | Invalid;

/** A parse function's answer when it cannot read the document. */
export interface Failed {
  readonly ok: false;
  readonly failure: Failure;
}

export function failed(failure: Failure): Failed {
  return { ok: false, failure };
}

// --- The answers (spec §6) ---

/** A written document read in its format's current shape: `stamp` is the current stamp. */
export interface ReadAsCurrent<N extends string, C> {
  readonly ok: true;
  readonly format: N;
  readonly stamp: string;
  readonly upgradedFrom: null;
  readonly value: C;
}

/** A written document of a frozen shape, upgraded in memory: `stamp` is the current stamp,
 *  `upgradedFrom` the frozen stamp the document carries, and each fact the frozen shape did not
 *  carry is the unknown marker in `value`. */
export interface ReadAsUpgraded<N extends string, U> {
  readonly ok: true;
  readonly format: N;
  readonly stamp: string;
  readonly upgradedFrom: string;
  readonly value: U;
}

/** What a written format's parse function answers: `C` is its current shape's value, `U` the value
 *  its frozen shapes upgrade to. */
export type WrittenResult<N extends string, C, U> =
  | ReadAsCurrent<N, C>
  | ReadAsUpgraded<N, U>
  | Failed;

/** A tool's report read against its format's shape. */
export interface ReadAsReport<N extends string, V> {
  readonly ok: true;
  readonly format: N;
  readonly value: V;
}

/** What a read format's parse function answers. */
export type ReadResult<N extends string, V> = ReadAsReport<N, V> | Failed;
