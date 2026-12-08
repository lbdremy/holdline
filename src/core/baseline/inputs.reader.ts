// The ports every tool's module of the core reads through, whatever the baseline: stdin, which
// carries the tool's report, and a baseline as a commit holds it.

/** What stdin holds: a terminal, never read, or the text piped in. */
export type Stdin =
  | { readonly kind: "terminal" }
  | { readonly kind: "text"; readonly text: string };

/** A baseline as a commit holds it: its text, none at that commit, or no such commit. `commit` is
 *  the full hash the ref resolved to. */
export type BaselineAtBase =
  | { readonly kind: "text"; readonly commit: string; readonly text: string }
  | { readonly kind: "missing"; readonly commit: string }
  | { readonly kind: "unresolved" };

/** The files git renamed between a commit and the working tree, each as the path it had and the
 *  path it has, relative to the project's folder; or why git could not list them. */
export type Renames =
  | { readonly ok: true; readonly renames: readonly Rename[] }
  | { readonly ok: false; readonly message: string };

/** A file's old path and its new one. */
export interface Rename {
  readonly from: string;
  readonly to: string;
}
