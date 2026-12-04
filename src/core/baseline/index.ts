// The shared baseline, the facade of src/core/baseline/: what every tool's module of the core reads
// of a baseline's entries, whatever its kinds.
export { compare } from "./compare.js";
export { DEBT, foundCounts, initialEntries, repeatedKeys } from "./entries.js";
export type { Entry, Found, Occurrence } from "./entries.js";
export { cappedBy, prune } from "./prune.js";
