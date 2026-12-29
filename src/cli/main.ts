#!/usr/bin/env node
// The holdline command line: its program, declared on the command library,
// @lbdremy/command-contract, and its entry. The program holds the `oxlint` group
// (src/cli/oxlint.command.ts, wired in oxlint.composition.ts), the `tsconfig` group
// (src/cli/tsconfig.command.ts, wired in tsconfig.composition.ts) and the `knip` group
// (src/cli/knip.command.ts, wired in knip.composition.ts), gathered with the preflight that asks
// git whether it answers in tools.composition.ts; it answers its version, its help, its contracts
// (`--json-schema`) and its usage spec, and refuses any other call with 64. Every side effect goes
// through src/adapters/, chosen here and in the compositions beside this file, never in a
// command's definition.
import { defineProgram, usageSpec } from "@lbdremy/command-contract";
import { processIo, runner } from "@lbdremy/command-contract/commander";
import { Effect } from "effect";
import { packageVersion } from "../adapters/system/packageVersion.js";
import {
  endQuietlyOnClosedStdout,
  endWith,
  processArguments,
  runningProcess,
  writeStderr,
  writeStdout,
} from "../adapters/system/stdout.js";
import { usageJson } from "../adapters/system/usageCli.js";
import { preflight, tools } from "./tools.composition.js";
import { answerUsage, usageAsked } from "./usage.command.js";

/** Written after each refusal's text. */
const REFUSAL_HINT = "Run `holdline --help` for usage.";

/** holdline's program: its two exit codes, the label of each code its commands declare, its
 *  `--usage` flags, its commands, and the preflight that asks git whether it answers before a
 *  `check` or `prune` reads its base. */
const holdline = defineProgram({
  name: "holdline",
  version: packageVersion(),
  summary: "Holds a linter's accepted findings in a file that only shrinks.",
  license: "Apache-2.0",
  versionAlias: "V",
  exits: { refused: 64, defect: 70 },
  exitLabels: {
    0: "done: nothing fails, or the file is written",
    1: "something fails",
    2: "refused: an input cannot be used",
  },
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
  refusalHint: REFUSAL_HINT,
  commands: tools,
  preflight: preflight(REFUSAL_HINT),
});

/** The code the call exits with, once its answer is written. */
async function answer(args: readonly string[]): Promise<number> {
  // `--usage` alone, or with its format, is answered before the runner reads the call: the usage
  // spec of the program's definitions, or its JSON through the `usage` CLI. The runner refuses any
  // other call that names it.
  const format = usageAsked(args);
  if (format !== undefined) {
    return answerUsage(usageSpec(holdline), format, { writeStdout, writeStderr, usageJson });
  }
  // The runner answers every other call: a refusal exits 64, a defect 70.
  try {
    const io = processIo(runningProcess());
    // No argument: the root help on stderr, refused: the runner's `--help` answer, sent to stderr.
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
