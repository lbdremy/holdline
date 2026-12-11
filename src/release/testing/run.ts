// The process runner of the release scripts: it runs a command and reports how it ended, never
// throwing on a non-zero exit, so that each caller says in its own words what failed.
import { spawnSync } from "node:child_process";

/** Where a command runs, under which environment, and whether its output is captured (`pipe`) or
 *  streamed to the maintainer (`inherit`). */
export interface RunOptions {
  readonly cwd: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly stdio?: "pipe" | "inherit";
}

/** How a command ended. `code` is 1 when the command did not start or was killed, and `stderr` then
 *  says why. Under `inherit`, both texts are empty unless the command did not start. */
interface RunResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

export function run(
  command: string,
  args: readonly string[],
  { cwd, env, stdio = "pipe" }: RunOptions,
): RunResult {
  const { status, stdout, stderr, error } = spawnSync(command, args, {
    cwd,
    // Without an `env`, the command inherits this process's.
    ...(env === undefined ? {} : { env: { ...env } }),
    stdio,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return {
    code: status ?? 1,
    stdout: stdout ?? "",
    stderr: error === undefined ? (stderr ?? "") : error.message,
  };
}

/** A command and its arguments. */
export interface Command {
  readonly command: string;
  readonly args: readonly string[];
}

/** Runs each command in order, its output captured, stopping at the first that fails. Gives `null`
 *  when all pass, or the failed one's name and output. */
export function runEach(
  commands: readonly Command[],
  options: Pick<RunOptions, "cwd" | "env">,
): string | null {
  for (const { command, args } of commands) {
    const { code, stdout, stderr } = run(command, args, options);
    if (code !== 0) {
      const name = [command, ...args].join(" ");
      return `${name} failed:\n${`${stdout}${stderr}`.trim()}`;
    }
  }
  return null;
}

/** Runs git in `cwd`, its output captured. */
export function git(cwd: string, args: readonly string[], env?: RunOptions["env"]): RunResult {
  return run("git", args, env === undefined ? { cwd } : { cwd, env });
}

/** The paths `git status --porcelain -z` lists in `stdout`, staged or not, that are none of `paths`
 *  nor under one of them; a rename or a copy names both its paths. */
export function changedOutside(stdout: string, paths: readonly string[]): readonly string[] {
  const entries = stdout.split("\0");
  const listed: string[] = [];
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i] ?? "";
    if (entry.length > 3) {
      listed.push(entry.slice(3));
    }
    if (/^[RC]/u.test(entry)) {
      i += 1;
      listed.push(entries[i] ?? "");
    }
  }
  const within = (file: string): boolean =>
    paths.some(
      (owned) => file === owned || file.startsWith(owned.endsWith("/") ? owned : `${owned}/`),
    );
  return listed.filter((file) => !within(file));
}
