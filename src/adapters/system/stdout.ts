// The process at holdline's edge: the arguments it was called with, the process the command
// library's runner reads, its stdout and stderr, and its exit code. The command line (src/cli/)
// reaches the process only through here.
import process from "node:process";

/** Absorbs the error of a reader gone; throws any other, uncaught as without a listener. */
function absorbClosedPipe(error: unknown): void {
  if (!(error instanceof Error && "code" in error && error.code === "EPIPE")) {
    throw error;
  }
}

/** Lets the process end quietly when stdout's reader is gone (`holdline --usage | head -1`):
 *  nothing on stderr, and the exit code the call sets, as if its answer had been read. The process
 *  is not cut short: it ends once it has nothing left to do. A second call for the same stream adds
 *  nothing. */
export function endQuietlyOnClosedStdout(
  stdout: Pick<NodeJS.EventEmitter, "listeners" | "on"> = process.stdout,
): void {
  if (!stdout.listeners("error").includes(absorbClosedPipe)) {
    stdout.on("error", absorbClosedPipe);
  }
}

/** The arguments after the script. */
export function processArguments(): readonly string[] {
  return process.argv.slice(2);
}

/** The running process, as the command library's `processIo` reads it. */
export function runningProcess(): NodeJS.Process {
  return process;
}

/** Writes `text` on stdout; resolves once the write is handed off, whether it succeeded. Node
 *  writes to a pipe asynchronously. */
export async function writeStdout(text: string): Promise<void> {
  await new Promise<void>((resolve) => {
    process.stdout.write(text, () => {
      resolve();
    });
  });
}

/** Writes `text` on stderr; resolves once the write is handed off, whether it succeeded. */
export async function writeStderr(text: string): Promise<void> {
  await new Promise<void>((resolve) => {
    process.stderr.write(text, () => {
      resolve();
    });
  });
}

/** The code the process exits with once it has nothing left to do: Node writes what is pending on
 *  stdout and stderr before it exits, where `process.exit` could cut it. */
export function endWith(code: number): void {
  process.exitCode = code;
}
