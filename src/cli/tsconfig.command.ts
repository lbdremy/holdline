// `holdline tsconfig`: the commands that hold a TypeScript configuration's compiler options against
// the strictest set and tsconfig-baseline.json, each calling its use case of the core with the
// inputs the composition (tsconfig.composition.ts) gives it for the call's flags. A command reads
// `tsc --showConfig` on stdin through its input, not the runner's stdin source, so that a missing
// or broken configuration is refused with 2, its own code, and never with the program's 64. Each
// answers one `tsconfig-answer` for every outcome: the stamped document under `--json`, the
// verdict's lines and a refusal's sentence without; the exit is derived from it in
// verdicts.contract.ts, the same for every command.
import { Effect, Schema } from "effect";
import { defineCommand, defineGroup, reject } from "../commands/contract/index.js";
import type { Command, Group } from "../commands/contract/index.js";
import { check, DEFAULT_PROJECT, init, normalisedProject } from "../core/tsconfig/index.js";
import type { CheckInputs, Decision, InitInputs } from "../core/tsconfig/index.js";
import { renderTsconfigAnswer, tsconfigRefusalNote } from "./tsconfig.render.js";
import { stampedTsconfig, TsconfigAnswerOutput, verdicts } from "./verdicts.contract.js";

/** The configuration a call names, normalised, and the version `--typescript` gives (`null`:
 *  none). */
interface TsconfigCall {
  readonly project: string;
  readonly typescript: string | null;
}

/** What the composition gives the `tsconfig` commands: each use case's inputs for a call, and how a
 *  decided file is written. */
export interface TsconfigInputs {
  readonly check: (call: TsconfigCall) => CheckInputs;
  readonly init: (call: TsconfigCall) => InitInputs;
  readonly writeFile: (file: string, text: string) => Effect.Effect<void>;
}

/** How the commands are called, the configuration piped from tsc. */
const PIPE = "tsc --showConfig -p tsconfig.json | holdline tsconfig";

/** A version as `--typescript` takes it: `X.Y.Z`, with an optional `-suffix`. */
const VERSION = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/u;

/** The options every tsconfig command takes. */
const ConfigFlags = Schema.Struct({
  project: Schema.String.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_PROJECT)),
  ).annotateKey({
    identifier: "path",
    description:
      "The configuration piped in, by its path from this folder; it keys tsconfig-baseline.json's entries",
  }),
  typescript: Schema.optionalKey(Schema.String.check(Schema.isPattern(VERSION))).annotateKey({
    identifier: "version",
    description:
      "The TypeScript that printed the configuration, X.Y.Z; by default the typescript package installed here or in a folder above",
  }),
});

/** The call the flags make. */
const callOf = (flags: typeof ConfigFlags.Type): TsconfigCall => ({
  project: normalisedProject(flags.project),
  typescript: flags.typescript ?? null,
});

/** The stamped answer of a decision, once `writeFile` has written its files, in order. */
const answeredWith =
  ({ writeFile }: Pick<TsconfigInputs, "writeFile">) =>
  ({ answer, writes }: Decision): Effect.Effect<typeof TsconfigAnswerOutput.Type> =>
    Effect.as(
      Effect.forEach(writes, ({ file, text }) => writeFile(file, text), { discard: true }),
      stampedTsconfig(answer),
    );

const checkCommand = (inputs: TsconfigInputs): Command<never, unknown> =>
  defineCommand({
    name: "check",
    summary:
      "Compare tsc --showConfig on stdin with the strictest set and tsconfig-baseline.json; write nothing",
    help: "Reads the configuration `tsc --showConfig -p <config>` prints on stdin and holds it against the strictest set of compiler options of the running TypeScript (`--typescript`, or the installed package) and the entries tsconfig-baseline.json accepts for that configuration: every option looser than the strictest without an entry, every entry no longer needed (removed by `holdline tsconfig prune`) and every entry without a reason. Exits 0 when nothing fails; 1 when something does; 2 when stdin holds no resolved configuration, the configuration `--project` names is missing, unreadable or not the one piped, the running TypeScript is unknown, or the baseline is missing, cannot be read or does not list the configuration. Never writes a file.",
    examples: [`${PIPE} check`],
    input: { flags: reject(ConfigFlags) },
    output: reject(TsconfigAnswerOutput),
    exits: {},
    verdicts,
    run: ({ input }) =>
      Effect.flatMap(check(inputs.check(callOf(input.flags))), answeredWith(inputs)),
    render: renderTsconfigAnswer,
    notes: tsconfigRefusalNote,
  });

const initCommand = (inputs: TsconfigInputs): Command<never, unknown> =>
  defineCommand({
    name: "init",
    summary:
      "Add the missing options to a configuration and list it in tsconfig-baseline.json, once",
    help: "Reads the configuration `tsc --showConfig -p <config>` prints on stdin. Adds to the configuration `--project` names every option of the strictest set of the running TypeScript (`--typescript`, or the installed package) that it does not set and that is looser, at its strictest, writing `strict: true` instead of the `strict` family's members when it sets no `strict`; every other byte of the file stays, comments and trailing commas included. Then lists the configuration in tsconfig-baseline.json, creating it when there is none, with one entry and the reason `debt` for every option the configuration sets looser, beside the other configurations' entries. Exits 0 once written; 2 when stdin holds no resolved configuration, the configuration `--project` names is missing, unreadable or not the one piped, the running TypeScript is unknown, the baseline cannot be read, or the baseline already lists the configuration (lower it with `holdline tsconfig prune`), and nothing is written then.",
    examples: [`${PIPE} init`],
    input: { flags: reject(ConfigFlags) },
    output: reject(TsconfigAnswerOutput),
    exits: {},
    verdicts,
    run: ({ input }) =>
      Effect.flatMap(init(inputs.init(callOf(input.flags))), answeredWith(inputs)),
    render: renderTsconfigAnswer,
    notes: tsconfigRefusalNote,
  });

/** The `tsconfig` group, its commands run with the inputs the composition gives. */
export const tsconfigGroup = (inputs: TsconfigInputs): Group<never, unknown> =>
  defineGroup({
    name: "tsconfig",
    summary:
      "Holds the TypeScript compiler options against the strictest set and tsconfig-baseline.json",
    commands: [checkCommand(inputs), initCommand(inputs)],
  });
