// The base a `check` compares the working copy's baseline with: the commit its ref names, and the
// baseline committed there, read through the `BaselineAtBase` port. A ref that names no commit is
// the one refusal every tool shares; decoding the baseline is each tool's own.
import type { Refusal } from "./decision.logic.js";

/** A baseline as a commit holds it, in the shape of the `BaselineAtBase` port
 *  (inputs.reader.ts), which a logic file does not import: its text, none at that commit, or no
 *  such commit. */
type AtBase =
  | { readonly kind: "text"; readonly commit: string; readonly text: string }
  | { readonly kind: "missing"; readonly commit: string }
  | { readonly kind: "unresolved" };

/** The base as the answers name it: the ref the call gave and the full hash it resolved to. */
interface Base {
  readonly ref: string;
  readonly commit: string;
}

/** The base's baseline text, `null` when the file is missing at that commit; or why there is no
 *  base. */
type BaseRead =
  | { readonly ok: true; readonly base: Base; readonly text: string | null }
  | { readonly ok: false; readonly refusal: Refusal<"base-unresolved"> };

/** The base `ref` names, from what `atBase` read there: its commit and baseline text, or the
 *  refusal `base-unresolved` when the ref names no commit. */
export function baseOf(ref: string, atBase: AtBase): BaseRead {
  if (atBase.kind === "unresolved") {
    return {
      ok: false,
      refusal: {
        reason: "base-unresolved",
        message: `the base \`${ref}\` names no commit. Fetch it, or name another with --base.`,
      },
    };
  }
  return {
    ok: true,
    base: { ref, commit: atBase.commit },
    text: atBase.kind === "text" ? atBase.text : null,
  };
}
