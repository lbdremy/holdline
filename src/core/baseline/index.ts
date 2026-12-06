// The shared baseline, the facade of src/core/baseline/: what every tool's module of the core reads
// of a baseline, whatever its entries. The ports every tool reads through (stdin, a baseline as a
// commit holds it), the words an answer is written with, and the rule that a reason is empty;
// then the entries counted per file, rule and kind (Oxlint's, Knip's), their comparison and
// pruning. An entry keyed otherwise, with no count (the tsconfig module's, by configuration and
// option), keeps its own comparison in its module and shares only the ports, words and reason rule.
export { compare } from "./compare.logic.js";
export { DEBT, foundCounts, initialEntries, isUnreasoned, repeatedKeys } from "./entries.logic.js";
export type { Entry, Found, Occurrence } from "./entries.logic.js";
export type { BaselineAtBase, Stdin } from "./inputs.reader.js";
export { cappedBy, prune } from "./prune.logic.js";
export { counted } from "./words.logic.js";
