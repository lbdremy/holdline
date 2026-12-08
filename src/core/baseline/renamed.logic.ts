// The files git renamed since the base, applied to the base's entries: an entry of a renamed file
// is compared as if it already sat under the new path, so that moving a file with its entries is not
// growth. Pure, whatever the tool: each gives the `move` of its own entries.

/** A file's old path and its new one, in the shape of `Renames` (inputs.reader.ts), which a logic
 *  file does not import. */
interface Rename {
  readonly from: string;
  readonly to: string;
}

/** `entries` with those of a renamed file re-keyed to its new path, in order: `move` returns an
 *  entry under the path `to`, and every other entry stays as it was. */
export function rekeyed<E extends { readonly file: string }>(
  entries: readonly E[],
  renames: readonly Rename[],
  move: (entry: E, to: string) => E,
): readonly E[] {
  const target = new Map(renames.map(({ from, to }) => [from, to]));
  return entries.map((entry) => {
    const to = target.get(entry.file);
    return to === undefined ? entry : move(entry, to);
  });
}

/** The path `file` had at the base when git renamed it to `file`; `undefined` when it was not. */
function renamedFrom(renames: readonly Rename[], file: string): string | undefined {
  return renames.find(({ to }) => to === file)?.from;
}

/** `item` with the old path of its file as `renamedFrom` when git renamed the file; `item` itself
 *  otherwise. */
export function withRenamedFrom<T extends { readonly file: string }>(
  item: T,
  renames: readonly Rename[],
): T | (T & { readonly renamedFrom: string }) {
  const from = renamedFrom(renames, item.file);
  return from === undefined ? item : { ...item, renamedFrom: from };
}
