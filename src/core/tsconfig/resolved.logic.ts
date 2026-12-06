// The resolved configuration as stdin carries it: read into the boolean options it sets, or
// refused. Nothing a pipe can carry is read as a configuration with nothing looser: a terminal, an
// empty text, text that is not JSON (tsc's error text included), JSON that is not a resolved
// configuration (an Oxlint report) and a configuration whose field moved are each refused with
// their own reason.
import { holdline } from "../../contracts/holdline.js";
import type { Failure } from "../../contracts/failure.js";
import type { Refusal } from "./answer.logic.js";
import type { Flags } from "./effective.logic.js";

/** The boolean options the resolved configuration sets, or why it is refused. */
type ResolvedRead =
  | { readonly ok: true; readonly flags: Flags }
  | { readonly ok: false; readonly refusal: Refusal };

/** The top-level keys `tsc --showConfig` prints: an object with none of them is not its output. */
const PRINTED_KEYS = [
  "compilerOptions",
  "files",
  "include",
  "exclude",
  "references",
  "compileOnSave",
  "watchOptions",
  "typeAcquisition",
];

const refuse = (reason: Refusal["reason"], message: string): ResolvedRead => ({
  ok: false,
  refusal: { reason, message },
});

/** The JSON value of `text`, or `undefined` when it is not JSON. */
function jsonOf(text: string): { readonly value: unknown } | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return { value };
  } catch {
    return undefined;
  }
}

/** Whether a JSON value is meant as a resolved configuration: an object with a key tsc prints. One
 *  with any is read, so that a field that moved is named. */
const meantAsResolved = (value: unknown): boolean =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  PRINTED_KEYS.some((key) => Object.hasOwn(value, key));

/** The sentence of a resolved configuration that does not match the shape holdline reads. */
function movedField(failure: Failure, pipe: string): string {
  const { accepts } = holdline.parse["tsconfig-resolved"];
  const held =
    failure.kind === "invalid" && failure.path !== ""
      ? `\`${failure.path}\` as holdline reads it: ${failure.expected.charAt(0).toLowerCase()}${failure.expected.slice(1)}`
      : `what holdline reads: ${failure.message}`;
  return `the resolved configuration does not hold ${held}. holdline reads the configuration of ${accepts}: ${pipe}.`;
}

/** Reads the resolved configuration piped in, `null` when stdin is a terminal; `pipe` says how a
 *  person pipes it in. */
export function readResolved(piped: string | null, pipe: string): ResolvedRead {
  if (piped === null) {
    return refuse("stdin-terminal", `stdin is a terminal, not a pipe: ${pipe}`);
  }
  if (piped.trim() === "") {
    return refuse("stdin-empty", `no configuration on stdin: ${pipe}`);
  }
  const json = jsonOf(piped);
  if (json === undefined) {
    return refuse(
      "not-json",
      `stdin is not JSON, so not a resolved configuration (tsc writes its errors as text): ${pipe}`,
    );
  }
  if (!meantAsResolved(json.value)) {
    return refuse(
      "not-resolved-config",
      `stdin is JSON but not a resolved configuration, which holds \`compilerOptions\`: ${pipe}`,
    );
  }
  const read = holdline.parse["tsconfig-resolved"](piped);
  if (!read.ok) {
    return refuse("resolved-invalid", movedField(read.failure, pipe));
  }
  const flags = new Map<string, boolean>();
  for (const [option, value] of Object.entries(read.value.compilerOptions)) {
    if (typeof value === "boolean") {
      flags.set(option, value);
    }
  }
  return { ok: true, flags };
}
