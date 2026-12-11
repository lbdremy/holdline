// The shared baseline, the facade of src/core/baseline/: what every tool's module of the core reads
// of a baseline, whatever its entries. The ports every tool reads through (stdin, a baseline as a
// commit holds it), the words an answer is written with, the rule that a reason is empty, and the
// shapes every module shares (a refusal, a use case's decision); then the entries counted per file,
// rule and kind (Oxlint's), their comparison, pruning and raising, and what a raise does to the
// working copy of any baseline; and the growth of any baseline since its
// base, whatever its entries, and the base's entries re-keyed through the files git renamed since.
// An entry keyed otherwise, with no count
// (the tsconfig module's, by configuration and option; the knip module's, by file, issue type and
// name), keeps its own comparison in its module and shares only the ports, words, reason rule,
// `Refusal` and `Decision`.
export { baseOf } from "./base.logic.js";
export { compare } from "./compare.logic.js";
export type { Decision, Refusal } from "./decision.logic.js";
export {
  DEBT,
  foundCounts,
  initialEntries,
  initialReason,
  isUnreasoned,
  ordered,
  repeatedKeys,
  textOf,
} from "./entries.logic.js";
export type { Entry, Found, Occurrence } from "./entries.logic.js";
export type {
  BaselineAtBase,
  CheckBase,
  GitPresence,
  NoGit,
  Rename,
  Renames,
  Stdin,
} from "./inputs.reader.js";
export { growthSince, uncountedGrowthSince } from "./growth.logic.js";
export { cappedBy, prune } from "./prune.logic.js";
export { raiseCounted, workingCopyOf } from "./raise.logic.js";
export type { WorkingCopy } from "./raise.logic.js";
export { rekeyed, withRenamedFrom } from "./renamed.logic.js";
export { counted } from "./words.logic.js";
