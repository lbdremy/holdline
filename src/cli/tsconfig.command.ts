// `holdline tsconfig`: the commands that hold a TypeScript configuration's compiler options against
// the strictest set and the configuration's baseline file, each calling its use case of the core
// with the inputs the composition (tsconfig.composition.ts) gives it for the call's flags. A command
// reads `tsc --showConfig` on stdin through its input, not the runner's stdin source, so that a
// missing or broken configuration is refused with 2, its own code, and never with the program's 64.
// Each answers one `tsconfig-answer` for every outcome: the stamped document under `--json`, the
// verdict's lines and a refusal's sentence without; the exit is derived from it in
// verdicts.contract.ts, the same for every command.
import { Data, Effect, Schema } from "effect";
import { defineCommand, defineGroup, reject } from "../commands/contract/index.js";
import type { Command, Group, Inputs, RunContext } from "../commands/contract/index.js";
import { SPLIT_COMMAND } from "../contracts/tsconfigBaseline.js";
import type { CheckBase, GitPresence } from "../core/baseline/index.js";
import {
  check,
  DEFAULT_PROJECT,
  init,
  normalisedProject,
  projectProblem,
  prune,
  raise,
  refuse,
  split,
} from "../core/tsconfig/index.js";
import type {
  CheckInputs,
  Decision,
  InitInputs,
  PruneInputs,
  RaiseInputs,
  Split,
  SplitInputs,
} from "../core/tsconfig/index.js";
import { checkBase, headBase, pruneBase } from "./base.command.js";
import { RaiseFlags } from "./reason.contract.js";
import { renderSplit, renderTsconfigAnswer, tsconfigRefusalNote } from "./tsconfig.render.js";
import { stampedTsconfig, TsconfigAnswerOutput, verdicts } from "./verdicts.contract.js";

/** The configuration a call names, normalised, and the version `--typescript` gives (`null`:
 *  none). */
interface TsconfigCall {
  readonly project: string;
  readonly typescript: string | null;
}

/** What the composition gives the `tsconfig` commands: each use case's inputs for a call, `check`'s
 *  and `prune`'s for the base the call names, and how a decided file is written. */
export interface TsconfigInputs {
  readonly check: (call: TsconfigCall, base: CheckBase) => CheckInputs;
  readonly init: (call: TsconfigCall) => InitInputs;
  readonly prune: (call: TsconfigCall, base: string) => PruneInputs;
  readonly raise: (call: TsconfigCall, reason: string | null) => RaiseInputs;
  readonly split: SplitInputs;
  readonly writeFile: (write: Decision["writes"][number]) => Effect.Effect<void>;
  readonly removeBaseline: (file: string) => Effect.Effect<void>;
}

/** How the commands are called, the configuration piped from tsc. */
const PIPE = "tsc --showConfig -p tsconfig.json | holdline tsconfig";

/** A version as `--typescript` takes it: `X.Y.Z`, with an optional `-suffix`. */
const VERSION = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/u;

/** The options every tsconfig command takes. */
const ConfigFlags = Schema.Struct({
  project: Schema.String.check(Schema.makeFilter((project) => projectProblem(project) ?? undefined))
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_PROJECT)))
    .annotateKey({
      identifier: "path",
      description:
        "The configuration piped in, given by its path from this folder. The path ends with .json and stays under this folder: an absolute path, or one with a .. segment, is refused with exit code 64. Each configuration has its own baseline file, named after it: tsconfig.json's is tsconfig-baseline.json, tsconfig.test.json's is tsconfig.test-baseline.json",
    }),
  typescript: Schema.optionalKey(Schema.String.check(Schema.isPattern(VERSION))).annotateKey({
    identifier: "version",
    description:
      "The version of TypeScript that printed the configuration, as X.Y.Z. By default, it is the typescript package installed here or in a folder above",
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
    Effect.as(Effect.forEach(writes, writeFile, { discard: true }), stampedTsconfig(answer));

/** `check`'s options, beside the ones every command takes. */
const CheckFlags = Schema.Struct({
  ...ConfigFlags.fields,
  base: Schema.optionalKey(Schema.String).annotateKey({
    identifier: "ref",
    description:
      "The commit whose committed baseline file of the configuration the working copy's file is compared with, for example `--base origin/main`. It is required where git answers. Where git does not answer, because the folder is in no work tree or git does not run, leave it out, and `check` compares with no base",
  }),
});

const checkCommand = (inputs: TsconfigInputs): Command<never, GitPresence> =>
  defineCommand.expecting<GitPresence>()({
    name: "check",
    summary:
      "Compare tsc --showConfig on stdin with the strictest set and the configuration's baseline file; write nothing",
    help: [
      "Reads on stdin the configuration that `tsc --showConfig -p <config>` prints. It never writes a file.",
      "It holds that configuration against the strictest set of compiler options of the running TypeScript, which is the version `--typescript` gives or the installed package. It also holds it against the entries of its own baseline file. Each configuration has its own file, named after it: tsconfig.json's is tsconfig-baseline.json, tsconfig.test.json's is tsconfig.test-baseline.json, and packages/a/tsconfig.json's is packages/a/tsconfig-baseline.json.",
      "The check fails on every option looser than the strictest that has no entry, and on every entry without a reason. It also fails on every entry that is no longer needed. `holdline tsconfig prune` removes such an entry.",
      "It also reads the configuration's baseline file committed at `--base`, and names that base in its answer. It fails when that file has grown since that base; growth is judged on that file alone, and another configuration's file never enters it. The file grows through an entry added, or `debt` relabelled as an exception. A configuration whose file the base lacks is newly listed, and each of its entries is new.",
      `A tsconfig-baseline.json in the working copy that lists configurations other than tsconfig.json alone, as holdline 0.2.0 wrote it, is refused: split it once with \`${SPLIT_COMMAND}\`, then commit the split. The one committed at \`--base\` is still read per configuration.`,
      "Git may not answer in the folder, because the folder is in no work tree or git does not run. There, `--base` may be left out, and `check` then compares with no base and says why in its answer. Given there, `--base` is refused with exit code 2.",
      "Exit codes:",
      `- 0: nothing fails.\n- 1: something fails.\n- 2, when:\n  - stdin holds no resolved configuration\n  - the configuration that \`--project\` names is missing, cannot be read, or is not the one piped\n  - the running TypeScript is unknown\n  - tsconfig-baseline.json lists configurations other than tsconfig.json alone. Split it with \`${SPLIT_COMMAND}\`\n  - the configuration's baseline file is missing, cannot be read, or names another configuration\n  - \`--base\` names no commit, or the file committed there cannot be read or names another configuration\n  - \`--base\` is given where git does not answer`,
    ].join("\n\n"),
    examples: [`${PIPE} check --base origin/main`],
    input: { flags: reject(CheckFlags) },
    output: reject(TsconfigAnswerOutput),
    exits: {},
    verdicts,
    run: ({ input, preflight }) => {
      const call = callOf(input.flags);
      return Effect.flatMap(checkBase(preflight, input.flags.base), (based) =>
        based.ok
          ? Effect.flatMap(check(inputs.check(call, based.base)), answeredWith(inputs))
          : Effect.flatMap(refuse("check", call.project, based.refusal), answeredWith(inputs)),
      );
    },
    render: renderTsconfigAnswer,
    notes: tsconfigRefusalNote,
  });

const initCommand = (inputs: TsconfigInputs): Command<never, unknown> =>
  defineCommand({
    name: "init",
    summary: "Add the missing options to a configuration and write its own baseline file, once",
    help: [
      "Reads on stdin the configuration that `tsc --showConfig -p <config>` prints.",
      "It adds to the configuration file that `--project` names every option of the strictest set that the file does not set and that is looser. Each option is added at its strictest. When the file sets no `strict`, it writes `strict: true` instead of the members of the `strict` family. The strictest set is the one of the running TypeScript, which is the version `--typescript` gives or the installed package. Every other byte of the file stays as it was, comments and trailing commas included.",
      "It then writes the configuration's own baseline file, named after it: tsconfig.json's is tsconfig-baseline.json, tsconfig.test.json's is tsconfig.test-baseline.json. Each option that the configuration sets looser gets one entry, with the reason `debt`. It writes no other baseline file.",
      `A tsconfig-baseline.json that lists configurations other than tsconfig.json alone, as holdline 0.2.0 wrote it, is refused: split it once with \`${SPLIT_COMMAND}\`, then commit the split.`,
      "Exit codes:",
      `- 0: the files are written.\n- 2, and nothing is written, when:\n  - stdin holds no resolved configuration\n  - the configuration that \`--project\` names is missing, cannot be read, or is not the one piped\n  - the running TypeScript is unknown\n  - tsconfig-baseline.json lists configurations other than tsconfig.json alone. Split it with \`${SPLIT_COMMAND}\`\n  - the configuration's baseline file cannot be read, or names another configuration\n  - the configuration's baseline file already holds it. Lower it with \`holdline tsconfig prune\``,
    ].join("\n\n"),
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

/** `prune`'s options, beside the ones every command takes. */
const PruneFlags = Schema.Struct({
  ...ConfigFlags.fields,
  base: Schema.optionalKey(Schema.String).annotateKey({
    identifier: "ref",
    description:
      "The commit whose committed baseline file of the configuration is pruned, for example `--base HEAD`. It is required, because `prune` reads the baselines that git committed. So where git does not answer, `prune` is refused, whether `--base` is given or not. HEAD's file still caps the result. A base other than HEAD can only lower the file further, and it never restores what HEAD no longer accepts",
  }),
});

const pruneCommand = (inputs: TsconfigInputs): Command<never, GitPresence> =>
  defineCommand.expecting<GitPresence>()({
    name: "prune",
    summary:
      "Rewrite a configuration's baseline file from the base's, without the exceptions no longer needed",
    help: [
      "Reads on stdin the configuration that `tsc --showConfig -p <config>` prints. It also reads the configuration's own baseline file committed at the base and at HEAD. Each configuration has its own file, named after it: tsconfig.json's is tsconfig-baseline.json, tsconfig.test.json's is tsconfig.test-baseline.json. It never reads the working copy's file.",
      "From the base's file, it drops the entries that are no longer needed. It keeps every other entry that HEAD's file also holds, with the base's reasons, and it never adds an entry.",
      "It then overwrites that file with the result. So an entry added since the base is erased, and an entry that HEAD no longer accepts stays dropped.",
      "It writes no other configuration's file. So prunes of several configurations from the same base keep every drop, in any order.",
      "A base whose tsconfig-baseline.json lists configurations other than tsconfig.json alone, as holdline 0.2.0 wrote it, is read per configuration: `prune` takes the configuration's entries from it.",
      `A tsconfig-baseline.json at HEAD that lists configurations other than tsconfig.json alone is refused, even after a split that is not committed yet: split it once with \`${SPLIT_COMMAND}\`, commit the split, then prune.`,
      "Exit codes:",
      `- 0: the file is written, even when options are still looser. Reporting those is \`holdline tsconfig check\`'s job.\n- 2, and nothing is written, when:\n  - stdin holds no resolved configuration\n  - the configuration that \`--project\` names is missing, cannot be read, or is not the one piped\n  - the running TypeScript is unknown\n  - tsconfig-baseline.json at HEAD lists configurations other than tsconfig.json alone. Split it with \`${SPLIT_COMMAND}\` and commit the split\n  - the base names no commit\n  - the base or HEAD holds no baseline file for the configuration\n  - the file at the base or HEAD cannot be read, or names another configuration\n  - git does not answer in the folder`,
    ].join("\n\n"),
    examples: [`${PIPE} prune --base HEAD`],
    input: { flags: reject(PruneFlags) },
    output: reject(TsconfigAnswerOutput),
    exits: {},
    verdicts,
    run: ({ input, preflight }) => {
      const call = callOf(input.flags);
      return Effect.flatMap(pruneBase(preflight, input.flags.base), (based) =>
        based.ok
          ? Effect.flatMap(prune(inputs.prune(call, based.base)), answeredWith(inputs))
          : Effect.flatMap(refuse("prune", call.project, based.refusal), answeredWith(inputs)),
      );
    },
    render: renderTsconfigAnswer,
    notes: tsconfigRefusalNote,
  });

/** `raise`'s options: the ones every command takes, and the reason of the added entries. */
const TsconfigRaiseFlags = Schema.Struct({
  ...ConfigFlags.fields,
  ...RaiseFlags.fields,
});

const raiseCommand = (inputs: TsconfigInputs): Command<never, GitPresence> =>
  defineCommand.expecting<GitPresence>()({
    name: "raise",
    summary:
      "Raise a configuration's baseline file committed at HEAD to what the configuration sets looser",
    help: [
      "Reads on stdin the configuration that `tsc --showConfig -p <config>` prints. It also reads the configuration's own baseline file committed at HEAD. Each configuration has its own file, named after it: tsconfig.json's is tsconfig-baseline.json, tsconfig.test.json's is tsconfig.test-baseline.json. Run it after the strictest set gains an option.",
      "It adds an entry to that file for each option that the configuration sets looser than its entries accept. Each new entry has the reason `debt` or the one that `--reason` gives. It keeps every entry and its reason. It names the entries that are no longer needed, which `prune` drops once the raise is on the base.",
      "It reads and writes no other configuration's file. So raises of several configurations need no commit between them.",
      "It writes the file when the working copy's file holds HEAD's entries. When that file already holds the raise, it leaves it as it is. When the file holds anything else, it refuses. When it changed the file, it ends with the command that commits that file alone. It never stages or commits anything itself.",
      `A tsconfig-baseline.json at HEAD that lists configurations other than tsconfig.json alone, as holdline 0.2.0 wrote it, is refused: split it once with \`${SPLIT_COMMAND}\`, then commit the split.`,
      "Exit codes:",
      `- 0: the file is written, or left as it is.\n- 2, and nothing is written, when:\n  - stdin holds no resolved configuration\n  - the configuration that \`--project\` names is missing, cannot be read, or is not the one piped\n  - the running TypeScript is unknown\n  - tsconfig-baseline.json at HEAD lists configurations other than tsconfig.json alone. Split it with \`${SPLIT_COMMAND}\`\n  - HEAD holds no baseline file for the configuration. Write it with \`holdline tsconfig init\`\n  - the file at HEAD cannot be read, or names another configuration\n  - the working copy's file differs from both HEAD's and the raise\n  - git does not answer in the folder\n- 64: \`--reason\` is empty.`,
    ].join("\n\n"),
    examples: [`${PIPE} raise`],
    input: { flags: reject(TsconfigRaiseFlags) },
    output: reject(TsconfigAnswerOutput),
    exits: {},
    verdicts,
    run: ({ input, preflight }) => {
      const call = callOf(input.flags);
      const based = headBase(preflight);
      return based.ok
        ? Effect.flatMap(
            raise(inputs.raise(call, input.flags.reason ?? null)),
            answeredWith(inputs),
          )
        : Effect.flatMap(refuse("raise", call.project, based.refusal), answeredWith(inputs));
    },
    render: renderTsconfigAnswer,
    notes: tsconfigRefusalNote,
  });

/** Why `split` writes nothing: the sentence that says so. */
class SplitRefused extends Data.TaggedError("SplitRefused")<{ readonly sentence: string }> {}

/** A split applied: its files written, tsconfig-baseline.json last, then any removal. */
const applied = (
  { writeFile, removeBaseline }: Pick<TsconfigInputs, "writeFile" | "removeBaseline">,
  { writes, removes }: Split,
): Effect.Effect<void> =>
  Effect.andThen(
    Effect.forEach(writes, ({ file, text }) => writeFile({ file, kind: "baseline", text }), {
      discard: true,
    }),
    removes === null ? Effect.void : removeBaseline(removes),
  );

/** `split` exits 2 when it refuses, as every tsconfig command does. */
const SPLIT_REFUSED = 2;

const splitCommand = (inputs: TsconfigInputs): Command<never, unknown> =>
  defineCommand({
    name: "split",
    summary:
      "Split a tsconfig-baseline.json as holdline 0.2.0 wrote it into one file per configuration, once",
    help: [
      "Reads the working copy's tsconfig-baseline.json, as holdline 0.2.0 wrote it, one file for every configuration. It reads no stdin and no git.",
      "It writes one baseline file per configuration the file lists, named after it: tsconfig.json's is tsconfig-baseline.json, tsconfig.test.json's is tsconfig.test-baseline.json, and packages/a/tsconfig.json's is packages/a/tsconfig-baseline.json. Each file keeps every entry and reason of its configuration. A configuration with no entry gets a file with none. Two spellings of one configuration, such as ./tsconfig.test.json and tsconfig.test.json, are one configuration, named tsconfig.test.json.",
      "It writes tsconfig-baseline.json last, so a write that fails leaves it whole. When the file does not list tsconfig.json, it then removes tsconfig-baseline.json.",
      "It ends with each configuration's `check` and `prune` pipes, the files that replace tsconfig-baseline.json wherever the wiring names it, and the `git add` and `git commit` commands that land the split. It never stages or commits anything itself.",
      "It refuses, writing and removing nothing, when tsconfig-baseline.json is missing, cannot be read, holds two entries for a configuration and option, or already holds tsconfig.json alone. It also refuses when a file it would write already exists, or would be written in a folder that does not exist, or a configuration's file would leave this folder, or two configurations' files are one where case is ignored.",
      "It has no `--json`: it answers in text alone.",
      "Exit codes:",
      "- 0: the files are written.\n- 2, and nothing is written or removed, when:\n  - there is no tsconfig-baseline.json, or it already holds tsconfig.json alone: there is nothing to split\n  - tsconfig-baseline.json cannot be read, or holds two entries for a configuration and option\n  - tsconfig-baseline.json lists a configuration whose file would leave this folder\n  - tsconfig-baseline.json lists a configuration whose folder does not exist\n  - tsconfig-baseline.json lists two configurations whose files are one where case is ignored\n  - a file it would write already exists\n- 64: the call gives an option, `--json` included.",
    ].join("\n\n"),
    examples: ["holdline tsconfig split"],
    input: {},
    exits: { SplitRefused: SPLIT_REFUSED },
    errors: { SplitRefused: Schema.Struct({ sentence: Schema.String }) },
    jsonless: true,
    // The context is typed, so that the run's value (nothing) is inferred, as it is for a run that
    // reads no context: a command without an output contract answers nothing.
    run: ({ say }: RunContext<Inputs>): Effect.Effect<void, SplitRefused> =>
      Effect.flatMap(split(inputs.split), (decided) =>
        decided.ok
          ? Effect.andThen(applied(inputs, decided.split), say(renderSplit(decided.split)))
          : Effect.fail(new SplitRefused({ sentence: decided.message })),
      ),
    texts: { SplitRefused: ({ sentence }) => `✗ ${sentence}` },
  });

/** The `tsconfig` group, its commands run with the inputs the composition gives. */
export const tsconfigGroup = (inputs: TsconfigInputs): Group<never, GitPresence> =>
  defineGroup({
    name: "tsconfig",
    summary:
      "Holds the TypeScript compiler options against the strictest set and each configuration's baseline file",
    commands: [
      checkCommand(inputs),
      initCommand(inputs),
      pruneCommand(inputs),
      raiseCommand(inputs),
      splitCommand(inputs),
    ],
  });
