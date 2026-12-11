// A filter callback.
export const presentIds = (ids: readonly (number | undefined)[]): number[] =>
  ids.filter((id): id is number => id !== undefined);
