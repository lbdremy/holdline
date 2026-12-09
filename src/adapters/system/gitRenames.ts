// What `git diff-index --name-status -z -M --diff-filter=R` prints, read as renames. The parser is total:
// any text gives the renames it holds or the shape that is not one, and never throws.
import type { Renames } from "../../core/baseline/index.js";

/** A rename's status: `R` and git's similarity, as digits. */
const STATUS = /^R\d+$/u;

/** The answer for a text that is no list of renames, naming what was found. */
const unreadable = (found: string): Renames => ({
  ok: false,
  message: `git listed renames in a shape holdline does not read (${found})`,
});

/** The renames in `stdout`: NUL-separated triples of a status (`R<digits>`), the old path and the
 *  new one, each field ended by a NUL; or the first thing found that is no such triple. */
export function parseRenames(stdout: string): Renames {
  const fields = stdout.split("\0");
  // Each field ends with a NUL, so the last piece is empty: the text is empty or ends with a NUL.
  if (fields.pop() !== "") {
    return unreadable("no final NUL");
  }
  if (fields.length % 3 !== 0) {
    return unreadable(`${String(fields.length)} fields`);
  }
  const renames: { readonly from: string; readonly to: string }[] = [];
  for (let at = 0; at < fields.length; at += 3) {
    const [status = "", from = "", to = ""] = fields.slice(at, at + 3);
    if (!STATUS.test(status) || from === "" || to === "") {
      return unreadable(`status \`${status}\``);
    }
    renames.push({ from, to });
  }
  return { ok: true, renames };
}
