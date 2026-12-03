// `holdline --usage`: the usage spec the command library renders from the program's definitions,
// in KDL, or as JSON through the `usage` CLI. The entry answers it before the runner reads the call.
import { Duration, Effect } from "effect";
import { writeStderr, writeStdout } from "../adapters/stdout.js";
import { usageJson } from "../adapters/usageCli.js";

/** How long the answer may take to be handed off before the call ends without it. */
const USAGE_WRITE_TIMEOUT = Duration.seconds(5);
const USAGE_WRITE_TIMEOUT_EXIT_CODE = 1;

/** The format asked for: the word after `--usage-format`, else `kdl`. */
export function usageFormatOf(args: readonly string[]): string {
  const at = args.indexOf("--usage-format");
  return (at === -1 ? undefined : args[at + 1]) ?? "kdl";
}

const NOT_INSTALLED =
  "Error: The `usage` CLI is required for --usage-format json but was not found on PATH.\n" +
  "Install it with: brew install usage\n" +
  "See https://usage.jdx.dev/cli/ for other install options.\n" +
  "Tip: Run `holdline --usage` (without --usage-format) for the KDL format, which has no external dependency.\n";

/** Writes the usage spec `spec` in `format` and answers the exit code, once the answer is handed
 *  off. */
async function writeUsage(spec: string, format: string): Promise<number> {
  if (format !== "kdl" && format !== "json") {
    await writeStderr(
      `Error: invalid --usage-format value "${format}". Valid choices: kdl, json\n`,
    );
    return 1;
  }
  if (format === "kdl") {
    await writeStdout(spec);
    return 0;
  }
  const answered = usageJson(spec);
  if (answered.tag === "NotInstalled") {
    await writeStderr(NOT_INSTALLED);
    return 1;
  }
  if (answered.tag === "Failed") {
    await writeStderr(
      `Error: usage generate json failed (exit ${String(answered.status)}):\n${answered.output}\n`,
    );
    return 1;
  }
  await writeStdout(answered.json);
  return 0;
}

/** Answers `--usage` with the KDL usage spec `spec` in `format`, and the code the call exits with:
 *  a write not handed off within the timeout ends the call non-zero instead of hanging it. */
export async function answerUsage(spec: string, format: string): Promise<number> {
  const answered = Effect.promise(async () => {
    const code = await writeUsage(spec, format);
    return code;
  }).pipe(
    Effect.timeoutOrElse({
      duration: USAGE_WRITE_TIMEOUT,
      orElse: () =>
        Effect.promise(async () => {
          await writeStderr("Error: timed out flushing --usage output.\n");
        }).pipe(Effect.as(USAGE_WRITE_TIMEOUT_EXIT_CODE)),
    }),
  );
  const code = await Effect.runPromise(answered);
  return code;
}
