// The scratch repository the release tests run in: a temporary repository on `main`, under a git
// environment of its own, so that neither the maintainer's configuration, keys nor hooks reach a
// test, and no git a test runs can see holdline's own repository. Its identity and its refusal to
// sign are in the repository's configuration. The cut's scratch repository adds a bare `origin`, a
// throwaway SSH signing key, a second clone of `origin`, and a repository ready to cut.
import {
  chmodSync,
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
import { digestOf } from "../../contracts/testing/history.js";
import { cut, releaseChecks } from "./cut.js";
import { git, run } from "./run.js";
import type { Command } from "./run.js";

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
  /** A folder outside the repository, removed with it. */
  readonly folder: string;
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
  /** Runs git in the repository and gives its output, throwing when it fails. */
  readonly git: (args: readonly string[]) => string;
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

/** git in `cwd` under `env`, giving its output and throwing when it fails. */
function gitIn(
  cwd: string,
  env: Readonly<Record<string, string>>,
): (args: readonly string[]) => string {
  return (args) => {
    const { code, stdout, stderr } = git(cwd, args, env);
    if (code !== 0) {
      throw new Error(`git ${args.join(" ")} ended with ${code}: ${stderr}`);
    }
    return stdout;
  };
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
  const inRepository = gitIn(root, env);
  inRepository(["init", "--quiet", "--initial-branch=main"]);
  inRepository(["config", "user.name", "holdline"]);
  inRepository(["config", "user.email", "holdline@example.invalid"]);
  inRepository(["config", "commit.gpgsign", "false"]);
  inRepository(["config", "tag.gpgSign", "false"]);
  return {
    root,
    folder,
    env,
    git: inRepository,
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

interface ScratchCut extends ScratchRelease {
  /** The bare repository the scratch repository names `origin`. */
  readonly origin: string;
  /** Runs git in `origin` and gives its output, throwing when it fails. */
  readonly inOrigin: (args: readonly string[]) => string;
  /** Runs git in a second clone of `origin`, to push behind the cut's back. */
  readonly elsewhere: (args: readonly string[]) => string;
  /** Makes `origin` refuse every push, or every push that carries no tag. */
  readonly refuse: (pushes: "every" | "untagged") => void;
  /** Cuts with the fixture's formats and fake generators, every check passing unless `options`
   *  says otherwise, and captures its lines. */
  readonly cut: (options?: Partial<Pick<CutOptions, "checks" | "formats">>) => {
    readonly code: number;
    readonly out: readonly string[];
    readonly err: readonly string[];
  };
  /** The repository and `origin`'s refs, as they are now. */
  readonly state: () => unknown;
}

type CutOptions = Parameters<typeof cut>[0];

/** holdline's written formats. */
const NAMES =
  "oxlint-baseline check-answer tsconfig-baseline tsconfig-answer knip-report knip-baseline knip-answer".split(
    " ",
  );

/** The written formats of the repository ready to cut: `oxlint-baseline` stamped 0.2.0, every other
 *  one at 0.1.0. */
export const READY_FORMATS = NAMES.map((name) => ({
  name,
  stamp: name === "oxlint-baseline" ? "0.2.0" : "0.1.0",
}));

/** The lock of the repository ready to cut: every format at 0.1.0. */
const LOCKED = Object.fromEntries(NAMES.map((name) => [name, { "0.1.0": digestOf(name) }]));
export const READY_LOCK = `${JSON.stringify({ formats: LOCKED }, null, 2)}\n`;

export const READY_NOTES = "# holdline 0.2.0\n\n- A change a user sees.\n";
export const READY_MODULE = "export const OxlintBaselineV020 = 1;\n";
const READY_MODULE_PATH = "src/contracts/frozen/oxlint-baseline/v0.2.0.ts";

/** What each fake generator writes, and the word that names its text. */
const GENERATED = [
  ["json/oxlint-baseline.schema.json", "schema"],
  ["holdline.usage.kdl", "usage"],
  ["docs/cli/reference.md", "reference"],
] as const;

/** What the fake generators write while `package.json` names `version`, by path. */
export function generatedFiles(version: string): Readonly<Record<string, string>> {
  return Object.fromEntries(GENERATED.map(([file, word]) => [file, `${word} of ${version}\n`]));
}

/** Fake generators, which write `generatedFiles` of the version `package.json` names. */
export const FAKE_GENERATORS: readonly Command[] = GENERATED.map(([file, word]) => ({
  command: process.execPath,
  args: [
    "-e",
    [
      'const fs = require("node:fs");',
      'const { version } = JSON.parse(fs.readFileSync("package.json", "utf8"));',
      `fs.mkdirSync(require("node:path").dirname(${JSON.stringify(file)}), { recursive: true });`,
      `fs.writeFileSync(${JSON.stringify(file)}, ${JSON.stringify(`${word} of `)} + version + "\\n");`,
    ].join(" "),
  ],
}));

/** A fake check named `label`, which runs `script` with this Node. */
export function fakeCheck(label: string, script: string): Command & { readonly label: string } {
  return { label, command: process.execPath, args: ["-e", script] };
}

/** `origin`'s pre-receive hooks: each reads `<old> <new> <ref>` lines on its input. */
const HOOKS = {
  every: '#!/bin/sh\necho "the scratch origin refuses every push" >&2\nexit 1\n',
  untagged: `#!/bin/sh\ngrep -q " refs/tags/" && exit 0\necho "the scratch origin refuses a push with no tag" >&2\nexit 1\n`,
};

/** Gives the scratch repository a throwaway SSH signing key, or one whose key file does not exist. */
function configureSigning(scratch: ScratchRelease, canSign: boolean): void {
  const key = path.join(scratch.folder, "signing-key");
  const keygen = ["-t", "ed25519", "-N", "", "-q", "-C", "holdline", "-f", key];
  const generated = run("ssh-keygen", keygen, { cwd: scratch.folder, env: scratch.env });
  if (generated.code !== 0) {
    throw new Error(`ssh-keygen ended with ${generated.code}: ${generated.stderr}`);
  }
  const signers = path.join(scratch.folder, "allowed-signers");
  const publicKey = readFileSync(`${key}.pub`, "utf8").trim();
  writeFileSync(signers, `holdline@example.invalid ${publicKey}\n`);
  scratch.git(["config", "gpg.format", "ssh"]);
  scratch.git(["config", "user.signingkey", canSign ? key : `${key}-missing`]);
  scratch.git(["config", "gpg.ssh.allowedSignersFile", signers]);
}

/** A scratch repository ready to cut 0.2.0: written notes, `oxlint-baseline` stamped 0.2.0 and
 *  unlocked, stale generated files, committed on `main` and pushed to a bare `origin`, a second clone
 *  of which exists. Git signs with a throwaway SSH key, or, unless `canSign`, with a missing one. */
export function scratchCut({ canSign = true }: { readonly canSign?: boolean } = {}): ScratchCut {
  const scratch = scratchRelease();
  const { folder, env } = scratch;
  const origin = path.join(folder, "origin.git");
  const other = path.join(folder, "elsewhere");
  const inFolder = gitIn(folder, env);
  inFolder(["init", "--quiet", "--bare", "--initial-branch=main", origin]);
  configureSigning(scratch, canSign);
  scratch.write({
    "package.json": `{\n  "name": "scratch",\n  "version": "0.2.0"\n}\n`,
    "README.md": "# scratch\n",
    "history.lock.json": READY_LOCK,
    "docs/releases/0.2.0.md": READY_NOTES,
    [READY_MODULE_PATH]: READY_MODULE,
    ...Object.fromEntries(GENERATED.map(([file]) => [file, "stale\n"])),
  });
  scratch.commit("ready");
  scratch.git(["remote", "add", "origin", origin]);
  scratch.git(["push", "--quiet", "origin", "main"]);
  // As a clone has it; from git 2.48 the cut's fetch would create it, a change of its own.
  scratch.git(["remote", "set-head", "origin", "main"]);
  inFolder(["clone", "--quiet", origin, other]);
  const elsewhere = gitIn(other, env);
  elsewhere(["config", "user.name", "elsewhere"]);
  elsewhere(["config", "user.email", "elsewhere@example.invalid"]);
  const inOrigin = gitIn(origin, env);
  return {
    ...scratch,
    origin,
    inOrigin,
    elsewhere,
    refuse: (pushes): void => {
      const hook = path.join(origin, "hooks", "pre-receive");
      writeFileSync(hook, HOOKS[pushes]);
      chmodSync(hook, 0o755);
    },
    cut: (options = {}): ReturnType<ScratchCut["cut"]> => {
      const out: string[] = [];
      const err: string[] = [];
      const code = cut({
        root: scratch.root,
        env,
        formats: READY_FORMATS,
        generators: FAKE_GENERATORS,
        checks: (version) => releaseChecks(version).map(({ label }) => fakeCheck(label, "")),
        stdio: "pipe",
        output: {
          out: (line): void => {
            out.push(line);
          },
          err: (line): void => {
            err.push(line);
          },
        },
        ...options,
      });
      return { code, out, err };
    },
    state: () => ({
      local: scratch.snapshot(),
      origin: inOrigin(["for-each-ref", "--format=%(refname) %(objectname)"]),
    }),
  };
}
