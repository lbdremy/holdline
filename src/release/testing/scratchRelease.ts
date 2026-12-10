// The scratch repository the release tests run in: a temporary repository on `main`, under a git
// environment of its own, so that neither the maintainer's configuration, keys nor hooks reach a
// test, and no git a test runs can see holdline's own repository. Its identity and its refusal to
// sign are in the repository's configuration.
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { git, run } from "./run.js";

/** What a refused or rehearsed command must leave as it was. */
interface Snapshot {
  readonly status: string;
  readonly branches: string;
  readonly tags: string;
  readonly files: Readonly<Record<string, string>>;
}

interface ScratchRelease {
  /** The repository's folder. */
  readonly root: string;
  /** The environment of every process of the scratch repository: the `PATH`, and no git
   *  configuration but the repository's own. */
  readonly env: Readonly<Record<string, string>>;
  /** Writes each file, by its path from the root, its folders created. */
  readonly write: (files: Readonly<Record<string, string>>) => void;
  /** The text of a file, by its path from the root. */
  readonly read: (file: string) => string;
  /** Every file of the working tree, by its path from the root, with its text. */
  readonly files: () => Readonly<Record<string, string>>;
  /** Stages every file and commits. */
  readonly commit: (message?: string) => void;
  /** Tags HEAD, with a lightweight tag. */
  readonly tag: (name: string) => void;
  /** git's status, the commits of the branches, the tags and the files, as they are now. */
  readonly snapshot: () => Snapshot;
  /** Removes the scratch folder. */
  readonly remove: () => void;
}

/** The `PATH` this process was given, which finds git: a child prints it. */
function inheritedPath(cwd: string): string {
  return run(process.execPath, ["-p", "process.env.PATH"], { cwd }).stdout.trim();
}

/** Every file under `root` but git's own, by its path from `root`. */
function filesOf(root: string): Readonly<Record<string, string>> {
  const files = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)))
    .filter((file) => !file.startsWith(`.git${path.sep}`));
  return Object.fromEntries(
    files.map((file) => [file, readFileSync(path.join(root, file), "utf8")]),
  );
}

/** A new scratch repository on the branch `main`, with no commit. */
export function scratchRelease(): ScratchRelease {
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-release-")));
  const root = path.join(folder, "repository");
  const config = path.join(folder, "gitconfig");
  mkdirSync(root);
  writeFileSync(config, "");
  const env = {
    PATH: inheritedPath(folder),
    HOME: folder,
    GIT_CONFIG_GLOBAL: config,
    GIT_CONFIG_NOSYSTEM: "1",
  };
  const inRepository = (args: readonly string[]): string => {
    const { code, stdout, stderr } = git(root, args, env);
    if (code !== 0) {
      throw new Error(`git ${args.join(" ")} ended with ${code}: ${stderr}`);
    }
    return stdout;
  };
  inRepository(["init", "--quiet", "--initial-branch=main"]);
  inRepository(["config", "user.name", "holdline"]);
  inRepository(["config", "user.email", "holdline@example.invalid"]);
  inRepository(["config", "commit.gpgsign", "false"]);
  inRepository(["config", "tag.gpgSign", "false"]);
  return {
    root,
    env,
    write: (files): void => {
      for (const [file, text] of Object.entries(files)) {
        mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        writeFileSync(path.join(root, file), text);
      }
    },
    read: (file): string => readFileSync(path.join(root, file), "utf8"),
    files: () => filesOf(root),
    commit: (message = "scratch"): void => {
      inRepository(["add", "--all"]);
      inRepository(["commit", "--quiet", "--allow-empty", "--message", message]);
    },
    tag: (name): void => {
      inRepository(["tag", name]);
    },
    snapshot: () => ({
      status: inRepository(["status", "--porcelain", "--untracked-files=all"]),
      branches: inRepository(["log", "--branches", "--format=%H %D %s"]),
      tags: inRepository(["for-each-ref", "--format=%(refname) %(objectname)", "refs/tags"]),
      files: filesOf(root),
    }),
    remove: (): void => {
      rmSync(folder, { recursive: true, force: true });
    },
  };
}
