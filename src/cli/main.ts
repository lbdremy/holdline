// The holdline command line: its program, declared on the command library, and its entry. The
// program has no command yet; it answers its version, its help, its contracts (`--json-schema`)
// and its usage spec, and refuses any other call with 64. Every side effect goes through
// src/adapters/.
import { Effect } from "effect";
import { packageVersion } from "../adapters/packageVersion.js";
import {
  endQuietlyOnClosedStdout,
  endWith,
  processArguments,
  runningProcess,
  writeStderr,
} from "../adapters/stdout.js";
import { processIo, runner } from "../commands/commander/index.js";
import { defineProgram, usageSpec } from "../commands/contract/index.js";
import { answerUsage, usageAsked } from "./usage.js";

/** holdline's program: its two exit codes and its `--usage` flags, with no command yet. */
const holdline = defineProgram({
  name: "holdline",
  version: packageVersion(),
  summary: "Holds a linter's accepted findings in a file that only shrinks.",
  license: "Apache-2.0",
  versionAlias: "V",
  exits: { refused: 64, defect: 70 },
  usage: {
    flag: "usage",
    format: "usage-format",
    jsonSchema: "program",
    help: "Print the holdline.usage.kdl CLI spec and exit",
    formatHelp:
      "Format for --usage output: kdl (default, no external dependency) or json (requires the usage CLI)",
    formatDefault: "kdl",
    minUsageVersion: "1.0.0",
    groups: "plain",
  },
  // Written after each refusal's text.
  refusalHint: "Run `holdline --help` for usage.",
  commands: [],
});

/** The code the call exits with, once its answer is written. */
async function answer(args: readonly string[]): Promise<number> {
  // `--usage` alone, or with its format, is answered before the runner reads the call: the usage
  // spec of the program's definitions, or its JSON through the `usage` CLI. The runner refuses any
  // other call that names it.
  const format = usageAsked(args);
  if (format !== undefined) {
    return answerUsage(usageSpec(holdline), format);
  }
  // The runner answers every other call: a refusal exits 64, a defect 70.
  try {
    const io = processIo(runningProcess());
    // No argument: the root help on stderr, refused. With no command declared, the runner would
    // write the refusal's hint alone, so its `--help` answer is asked for and sent to stderr.
    if (args.length === 0) {
      await Effect.runPromise(runner.run(holdline, { ...io, argv: ["--help"], out: io.err }));
      return holdline.exits.refused;
    }
    return await Effect.runPromise(runner.run(holdline, io));
  } catch (error) {
    await writeStderr(`defect: ${error instanceof Error ? error.message : String(error)}\n`);
    return holdline.exits.defect;
  }
}

// Before anything is written: a reader that stops early ends the call quietly, whoever writes.
endQuietlyOnClosedStdout();
endWith(await answer(processArguments()));
