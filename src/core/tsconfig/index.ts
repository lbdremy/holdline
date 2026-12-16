// The tsconfig module of the core, its facade: one use case per command, each a function from the
// inputs it gathers to `{ answer, writes }`, and the ports its adapters implement (the named
// configuration, the installed TypeScript, the edit that adds options to a configuration's text;
// stdin and a baseline at a commit are the shared baseline's). It holds a resolved configuration
// against the strictest set of the running TypeScript and its own baseline file, named after it
// (configBaseline.logic.ts).
export { check } from "./check.query.js";
export type { CheckInputs } from "./check.query.js";
export { baselineFileFor, LEGACY_FILE } from "./configBaseline.logic.js";
export {
  BASELINE_FILE,
  DEFAULT_PROJECT,
  normalisedProject,
  projectProblem,
} from "./config.reader.js";
export type { Decision, InstalledTypescript, NamedConfig } from "./config.reader.js";
export { init } from "./init.command.js";
export type { InitInputs } from "./init.command.js";
export { prune } from "./prune.command.js";
export type { PruneInputs } from "./prune.command.js";
export { raise } from "./raise.command.js";
export type { RaiseInputs } from "./raise.command.js";
export { split } from "./split.command.js";
export type { Split, SplitInputs } from "./split.command.js";
// The answer of a call the command line refuses before a use case runs (`no-git`).
export { refuse } from "./refuse.query.js";
