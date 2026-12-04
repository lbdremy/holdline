// git, as the Oxlint commands ask it: the files of the working directory it tracks, and the
// untracked ones it does not ignore, each once, relative to that directory with `/` between
// folders. git is spawned with an argument list and no shell.
import { spawnSync } from "node:child_process";
import { Effect } from "effect";
import type { Listing } from "../core/oxlint/index.js";

/** git's output may be long in a large repository. */
const MAX_BUFFER = 256 * 1024 * 1024;

/** The first line git wrote on stderr. */
function whyNot(stderr: string): string {
  const [first = ""] = stderr.trim().split("\n");
  return first === "" ? "git ls-files failed" : first;
}

/** The files git tracks and the untracked ones it does not ignore, in `cwd`, in order, or why it
 *  cannot list them (`cwd` is not in a repository or does not exist, git is not installed). */
export const gitFiles = (cwd: string): Effect.Effect<Listing> =>
  Effect.sync((): Listing => {
    const { status, stdout, stderr, error } = spawnSync(
      "git",
      ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
      { cwd, encoding: "utf8", maxBuffer: MAX_BUFFER },
    );
    // git did not run: stdout and stderr hold nothing then.
    if (error !== undefined) {
      return { ok: false, message: error.message };
    }
    if (status !== 0) {
      return { ok: false, message: whyNot(stderr) };
    }
    const files = new Set(stdout.split("\0").filter((file) => file !== ""));
    return { ok: true, files: [...files].toSorted() };
  });
