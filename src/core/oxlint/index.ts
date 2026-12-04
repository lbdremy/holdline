// The Oxlint module of the core, its facade: one use case per command, each a function from the
// inputs it gathers to `{ answer, write }`, and the ports its adapters implement.
export { counted } from "./answer.logic.js";
export { BASELINE_FILE } from "./baseline.reader.js";
export type { BaselineAtBase, Decision } from "./baseline.reader.js";
export { check } from "./check.query.js";
export type { CheckInputs } from "./check.query.js";
export type { CodeInputs, Comment, FileComments, Listing, Stdin } from "./code.reader.js";
export { init } from "./init.command.js";
export type { InitInputs } from "./init.command.js";
export { prune } from "./prune.command.js";
export type { PruneInputs } from "./prune.command.js";
