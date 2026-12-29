// holdline run as a project runs it: a child process on src/cli/main.ts through tsx, in the
// project's folder, Oxlint's report on its stdin. tsx is resolved from holdline's repository, so
// the folder needs no node_modules.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const MAIN = fileURLToPath(new URL("../main.ts", import.meta.url));
const TSX = import.meta.resolve("tsx");
/** Makes the child's stdin say it is a terminal, which a test has none of to give. */
const AS_TERMINAL = "data:text/javascript,process.stdin.isTTY=true";

/** The command that runs holdline from any folder, for a script that the tests write. */
export const HOLDLINE: readonly string[] = [process.execPath, "--import", TSX, MAIN];

/** How long one call may run: a tsx start takes about half a second. */
const CALL_TIMEOUT_MS = 30_000;

/** What a call of holdline ended with. `code` is `null` when a signal ended it. */
export interface Ran {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** Runs holdline with `args` in `cwd`, `input` on its stdin; with `terminal`, its stdin says it is
 *  one; with `env`, in that environment instead of the test's (node itself is run by its path). */
export function runHoldline(
  args: readonly string[],
  call: {
    readonly cwd: string;
    readonly input: string;
    readonly terminal?: boolean;
    readonly env?: Readonly<Record<string, string>>;
  },
): Ran {
  const terminal = call.terminal === true ? ["--import", AS_TERMINAL] : [];
  const node = ["--import", TSX, ...terminal, MAIN, ...args];
  const { status, stdout, stderr } = spawnSync(process.execPath, node, {
    cwd: call.cwd,
    encoding: "utf8",
    input: call.input,
    timeout: CALL_TIMEOUT_MS,
    ...(call.env === undefined ? {} : { env: call.env }),
  });
  return { code: status, stdout, stderr };
}
