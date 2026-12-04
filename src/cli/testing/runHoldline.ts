// holdline run as a project runs it: a child process on src/cli/main.ts through tsx, in the
// project's folder, Oxlint's report on its stdin. tsx is resolved from holdline's repository, so
// the folder needs no node_modules.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const MAIN = fileURLToPath(new URL("../main.ts", import.meta.url));
const TSX = import.meta.resolve("tsx");

/** How long one call may run: a tsx start takes about half a second. */
const CALL_TIMEOUT_MS = 30_000;

/** What a call of holdline ended with. `code` is `null` when a signal ended it. */
export interface Ran {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** Runs holdline with `args` in `cwd`, `input` on its stdin. */
export function runHoldline(
  args: readonly string[],
  call: { readonly cwd: string; readonly input: string },
): Ran {
  const { status, stdout, stderr } = spawnSync(process.execPath, ["--import", TSX, MAIN, ...args], {
    cwd: call.cwd,
    encoding: "utf8",
    input: call.input,
    timeout: CALL_TIMEOUT_MS,
  });
  return { code: status, stdout, stderr };
}
