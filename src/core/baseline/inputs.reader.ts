// The ports every tool's module of the core reads through, whatever the baseline: stdin, which
// carries the tool's report, and a baseline as a commit holds it.

/** What stdin holds: a terminal, never read, or the text piped in. */
export type Stdin =
  | { readonly kind: "terminal" }
  | { readonly kind: "text"; readonly text: string };

/** A baseline as a commit holds it: its text, none at that commit, or no such commit. */
export type BaselineAtBase =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "missing" }
  | { readonly kind: "unresolved" };
