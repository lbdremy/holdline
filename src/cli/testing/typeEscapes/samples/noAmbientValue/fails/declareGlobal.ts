// A value declared in `declare global`.
// Every module may read the global; nothing defines it.
declare global {
  const typeEscapesSampleFlag: boolean;
}

export const flagged = (): boolean => typeEscapesSampleFlag;
