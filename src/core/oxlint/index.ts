// The Oxlint module of the core, its facade: one use case per command, each a function from the
// inputs it gathers to `{ answer, write }`, and the ports its adapters implement. The ports every
// tool shares (`Stdin`, `BaselineAtBase`) and the answer's words (`counted`) are the shared
// baseline's, exported by src/core/baseline/index.ts.
export { BASELINE_FILE } from "./baseline.reader.js";
export type { Decision } from "./baseline.reader.js";
export { check } from "./check.query.js";
export type { CheckInputs } from "./check.query.js";
export type { CodeInputs, Comment, FileComments, Listing } from "./code.reader.js";
export { init } from "./init.command.js";
export type { InitInputs } from "./init.command.js";
export { prune } from "./prune.command.js";
export type { PruneInputs } from "./prune.command.js";
export { raise } from "./raise.command.js";
export type { RaiseInputs } from "./raise.command.js";
// The answer of a call the command line refuses before a use case runs (`no-git`).
export { refuse } from "./refuse.query.js";
