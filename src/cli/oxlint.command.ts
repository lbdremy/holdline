// `holdline oxlint`: the commands that hold Oxlint's findings against oxlint-baseline.json, each
// calling its use case of the core with the inputs the composition (main.ts) gives it. A command
// reads Oxlint's report on stdin through its input, not the runner's stdin source, so that a missing
// or broken report is refused with 2, its own code, and never with the program's 64. Each answers
// one `check-answer` for every outcome: the stamped document under `--json`, the verdict's lines and
// a refusal's sentence without; the exit is derived from it in verdicts.contract.ts. `check`,
// `init` and `raise` can answer 1; `prune` answers 0 or 2.
import { Effect, Schema } from "effect";
import { defineCommand, defineGroup, reject } from "../commands/contract/index.js";
import type { Command, Group } from "../commands/contract/index.js";
import type { CheckAnswer } from "../contracts/checkAnswer.js";
import type { CheckBase, GitPresence } from "../core/baseline/index.js";
import { BASELINE_FILE, check, init, prune, raise, refuse } from "../core/oxlint/index.js";
import type {
  CheckInputs,
  Decision,
  InitInputs,
  PruneInputs,
  RaiseInputs,
} from "../core/oxlint/index.js";
import { checkBase, headBase, pruneBase } from "./base.command.js";
import { refusalNote, renderAnswer } from "./oxlint.render.js";
import { RaiseFlags } from "./reason.contract.js";
import { Answer, refusedOnly, stamped, verdicts } from "./verdicts.contract.js";

/** What the composition gives the `oxlint` commands: each use case's inputs, `check`'s and `prune`'s
 *  for the base their call names, and how a decided baseline is written. */
export interface OxlintInputs {
  readonly check: (base: CheckBase) => CheckInputs;
  readonly init: InitInputs;
  readonly prune: (base: string) => PruneInputs;
  readonly raise: (reason: string | null) => RaiseInputs;
  readonly writeBaseline: (text: string) => Effect.Effect<void>;
}

/** How the commands are called, the report piped from Oxlint. */
const PIPE =
  "{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint";

/** The stamped answer of a decision, once `writeBaseline` has written its baseline, when it has
 *  one. */
const answeredWith =
  ({ writeBaseline }: Pick<OxlintInputs, "writeBaseline">) =>
  ({ answer, write }: Decision): Effect.Effect<typeof Answer.Type> =>
    Effect.as(write === null ? Effect.void : writeBaseline(write), stamped(answer));

/** The answer's lines on stdout, the baseline named as the commands hold it. */
const render = (answer: CheckAnswer): string => renderAnswer(answer, BASELINE_FILE);

const initCommand = (inputs: OxlintInputs): Command<never, unknown> =>
  defineCommand({
    name: "init",
    summary: "Write oxlint-baseline.json from Oxlint's report, once",
    help: [
      "Reads Oxlint's JSON report on stdin and writes oxlint-baseline.json.",
      "The file has one entry for each file, rule and kind that the code has today. Each entry holds its count and the reason `debt`, or the reason that its directives give after ` -- `.",
      "Exit codes:",
      "- 0: the baseline is written.\n- 1: a directive names no rule, and no entry can accept it.\n- 2, and nothing is written, when:\n  - stdin holds no Oxlint report\n  - the report covers other files than the ones git lists\n  - the baseline already exists",
    ].join("\n\n"),
    examples: [`${PIPE} init`],
    input: {},
    output: reject(Answer),
    exits: {},
    verdicts,
    run: () => Effect.flatMap(init(inputs.init), answeredWith(inputs)),
    render,
    notes: refusalNote,
  });

/** `check`'s options. */
const CheckFlags = Schema.Struct({
  base: Schema.optionalKey(Schema.String).annotateKey({
    identifier: "ref",
    description:
      "The commit whose committed oxlint-baseline.json the working copy's file is compared with, for example `--base origin/main`. It is required where git answers. Where git does not answer, because the folder is in no work tree or git does not run, leave it out, and `check` compares with no base",
  }),
});

const checkCommand = (inputs: OxlintInputs): Command<never, GitPresence> =>
  defineCommand.expecting<GitPresence>()({
    name: "check",
    summary: "Compare Oxlint's report on stdin with oxlint-baseline.json; write nothing",
    help: [
      "Reads Oxlint's JSON report on stdin and compares what the code has with oxlint-baseline.json. It never writes a file.",
      "The check fails on every count past the baseline, and on every entry above what the code has. `holdline oxlint prune` lowers such an entry. It also fails on every entry without a reason, and on every directive that names no rule.",
      "The check then compares oxlint-baseline.json with the one committed at `--base`, read as that ref names it. It fails when the baseline has grown since that base. The baseline grows through an entry that the base does not hold, a count above the base's, or an entry that the base accepted as `debt` and that now has another reason. Lowering the baseline never fails, whether an entry is removed, a count is lowered, a reason becomes `debt`, or one exception is reworded as another. The answer names the base and lists what grew.",
      "Git may not answer in the folder, because the folder is in no work tree or git does not run. There, `--base` may be left out, and `check` then compares with no base and says why in its answer. Given there, `--base` is refused with exit code 2.",
      "Exit codes:",
      "- 0: nothing fails.\n- 1: something fails, growth included.\n- 2, when:\n  - stdin holds no Oxlint report\n  - the report covers other files than the ones git lists\n  - the baseline is missing or cannot be read\n  - `--base` names no commit, or its baseline cannot be read\n  - `--base` is given where git does not answer",
    ].join("\n\n"),
    examples: [`${PIPE} check --base origin/main`],
    input: { flags: reject(CheckFlags) },
    output: reject(Answer),
    exits: {},
    verdicts,
    run: ({ input, preflight }) =>
      Effect.flatMap(checkBase(preflight, input.flags.base), (based) =>
        based.ok
          ? Effect.flatMap(check(inputs.check(based.base)), answeredWith(inputs))
          : Effect.flatMap(refuse("check", based.refusal), answeredWith(inputs)),
      ),
    render,
    notes: refusalNote,
  });

/** `prune`'s options. */
const PruneFlags = Schema.Struct({
  base: Schema.optionalKey(Schema.String).annotateKey({
    identifier: "ref",
    description:
      "The commit whose committed oxlint-baseline.json is lowered, for example `--base HEAD`. It is required, because `prune` reads the baselines that git committed. So where git does not answer, `prune` is refused, whether `--base` is given or not. HEAD's baseline still caps the result. A base other than HEAD can only lower the file further, and it never restores what HEAD no longer accepts",
  }),
});

const pruneCommand = (inputs: OxlintInputs): Command<never, GitPresence> =>
  defineCommand.expecting<GitPresence>()({
    name: "prune",
    summary: "Rewrite oxlint-baseline.json from the base's, lowered to what the code has",
    help: [
      "Reads Oxlint's JSON report on stdin, and the oxlint-baseline.json committed at the base and at HEAD. It never reads the working copy's file.",
      "It lowers each entry of the base's file to the smallest of its count, HEAD's count and what the code has. HEAD's count is 0 when HEAD has no such entry. It drops the entries lowered to 0, keeps every reason, and never adds or raises an entry.",
      "It then overwrites oxlint-baseline.json with the result. So an entry added since the base is erased, and an entry that HEAD no longer accepts stays dropped.",
      "Exit codes:",
      "- 0: the file is written, even when the code still goes past it. Reporting that is `holdline oxlint check`'s job.\n- 2, and nothing is written, when:\n  - stdin holds no Oxlint report\n  - the report covers other files than the ones git lists\n  - the base names no commit\n  - the base or HEAD holds no baseline that can be read\n  - git does not answer in the folder",
    ].join("\n\n"),
    examples: [`${PIPE} prune --base HEAD`],
    input: { flags: reject(PruneFlags) },
    output: reject(Answer),
    exits: {},
    verdicts: refusedOnly,
    run: ({ input, preflight }) =>
      Effect.flatMap(pruneBase(preflight, input.flags.base), (based) =>
        based.ok
          ? Effect.flatMap(prune(inputs.prune(based.base)), answeredWith(inputs))
          : Effect.flatMap(refuse("prune", based.refusal), answeredWith(inputs)),
      ),
    render,
    notes: refusalNote,
  });

const raiseCommand = (inputs: OxlintInputs): Command<never, GitPresence> =>
  defineCommand.expecting<GitPresence>()({
    name: "raise",
    summary: "Raise the oxlint-baseline.json committed at HEAD to what the code has",
    help: [
      "Reads Oxlint's JSON report on stdin, and the oxlint-baseline.json committed at HEAD. Run it after a rule is turned on.",
      "It adds an entry for each file, rule and kind that goes past the baseline. Each new entry has the reason `debt`, the reason its directives give after ` -- `, or the one that `--reason` gives. It raises each count that is below what the code has, and it keeps every entry and its reason. It names the entries found 0 times, which `prune` drops once the raise is on the base.",
      "It writes oxlint-baseline.json when the working copy's file holds HEAD's entries. When that file already holds the raise, it leaves it as it is. When the file holds anything else, it refuses. When it changed the file, it ends with the command that commits that file alone, unless a directive names no rule. It never stages or commits anything itself.",
      "Exit codes:",
      "- 0: the file is written, or left as it is.\n- 1: a directive names no rule, and no entry can accept it. The rest is written.\n- 2, and nothing is written, when:\n  - stdin holds no Oxlint report\n  - the report covers other files than the ones git lists\n  - HEAD holds no baseline that can be read\n  - the working copy's file differs from both HEAD's and the raise\n  - git does not answer in the folder\n- 64: `--reason` is empty.",
    ].join("\n\n"),
    examples: [`${PIPE} raise`],
    input: { flags: reject(RaiseFlags) },
    output: reject(Answer),
    exits: {},
    verdicts,
    run: ({ input, preflight }) => {
      const based = headBase(preflight);
      return based.ok
        ? Effect.flatMap(raise(inputs.raise(input.flags.reason ?? null)), answeredWith(inputs))
        : Effect.flatMap(refuse("raise", based.refusal), answeredWith(inputs));
    },
    render,
    notes: refusalNote,
  });

/** The `oxlint` group, its commands run with the inputs the composition gives. */
export const oxlintGroup = (inputs: OxlintInputs): Group<never, GitPresence> =>
  defineGroup({
    name: "oxlint",
    summary: "Holds Oxlint's findings against oxlint-baseline.json",
    commands: [
      checkCommand(inputs),
      pruneCommand(inputs),
      raiseCommand(inputs),
      initCommand(inputs),
    ],
  });
