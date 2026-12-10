// A snapshot of named files and folders of a working tree, and their restore. The rehearsal puts back
// what it wrote with it, and never with git, since it may run on a tree with uncommitted changes:
// nothing outside the paths named here is read or written.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

/** Every file under `folder`, a path from `root`, by its path from `root`: none when the folder does
 *  not exist. */
function filesUnder(root: string, folder: string): readonly string[] {
  const absolute = path.join(root, folder);
  if (!existsSync(absolute)) {
    return [];
  }
  return readdirSync(absolute, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)));
}

/** Records the bytes of each of `files`, or its absence, and the files of each of `folders` with
 *  their bytes, all by their paths from `root`. Gives the restore: it writes back what was recorded,
 *  deletes the files that did not exist and those added to a folder. */
export function snapshot(
  root: string,
  files: readonly string[],
  folders: readonly string[] = [],
): () => void {
  const trees = folders.map((folder) => ({
    folder,
    existed: existsSync(path.join(root, folder)),
    kept: new Set(filesUnder(root, folder)),
  }));
  const recorded = [...files, ...trees.flatMap(({ kept }) => [...kept])].map((file) => {
    const absolute = path.join(root, file);
    return { absolute, bytes: existsSync(absolute) ? readFileSync(absolute) : undefined };
  });
  return () => {
    for (const { folder, existed, kept } of trees) {
      for (const file of filesUnder(root, folder).filter((found) => !kept.has(found))) {
        rmSync(path.join(root, file));
      }
      if (!existed) {
        rmSync(path.join(root, folder), { recursive: true, force: true });
      }
    }
    for (const { absolute, bytes } of recorded) {
      if (bytes === undefined) {
        rmSync(absolute, { force: true });
      } else {
        mkdirSync(path.dirname(absolute), { recursive: true });
        writeFileSync(absolute, bytes);
      }
    }
  };
}
