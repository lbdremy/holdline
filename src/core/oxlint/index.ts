// The Oxlint module of the core, its facade: one use case per command, each a function from the
// inputs it gathers to `{ answer, write }`, and the types its adapters answer with.
export { check } from "./check.js";
export { BASELINE_FILE, counted } from "./answer.js";
export type { Decision } from "./answer.js";
export type { Comment } from "./directives.js";
export { init } from "./init.js";
export { prune } from "./prune.js";
export type { BaselineAtBase } from "./prune.js";
export type { FileComments, Listing } from "./read.js";
export type { Stdin } from "./report.js";
