// A filter callback, its predicate inferred.
export const presentIds = (ids: readonly (number | undefined)[]): number[] =>
  ids.filter((id) => id !== undefined);
