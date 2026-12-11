// `holdline oxlint`: the commands that hold Oxlint's findings against oxlint-baseline.json, each
// calling its use case of the core with the inputs the composition (main.ts) gives it. A command
// reads Oxlint's report on stdin through its input, not the runner's stdin source, so that a missing
// or broken report is refused with 2, its own code, and never with the program's 64. Each answers
// one `check-answer` for every outcome: the stamped document under `--json`, the verdict's lines and
// a refusal's sentence without; the exit is derived from it in verdicts.contract.ts, the same for
// every command.
import { Effect, Schema } from "effect";
import { defineCommand, defineGroup, refusalMessage, reject } from "../commands/contract/index.js";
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
import { Answer, stamped, verdicts } from "./verdicts.contract.js";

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
    help: "Reads Oxlint's JSON report on stdin and writes oxlint-baseline.json: one entry per file, rule and kind the code has today, with its count and the reason `debt`, or the reason its directives give after ` -- `. Exits 0 once written; 1 when a directive names no rule, which no entry accepts; 2 when stdin holds no Oxlint report, the report covers other files than git lists, or the baseline exists, and nothing is written then.",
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
      "The commit whose committed oxlint-baseline.json the working copy's is compared with, for example `--base origin/main`. Required where git answers; where it does not (the folder is in no work tree, or git does not run), leave it out and `check` compares with no base",
  }),
});

const checkCommand = (inputs: OxlintInputs): Command<never, GitPresence> =>
  defineCommand.expecting<GitPresence>()({
    name: "check",
    summary: "Compare Oxlint's report on stdin with oxlint-baseline.json; write nothing",
    help: "Reads Oxlint's JSON report on stdin and compares what the code has with oxlint-baseline.json: every count past the baseline, every entry above what the code has (lowered by `holdline oxlint prune`), every entry without a reason and every directive that names no rule. It also compares oxlint-baseline.json with the one committed at `--base`, read as that ref names it, and fails when the baseline grew since: an entry the base does not hold, a count above the base's, or an entry the base accepted as `debt` that now has another reason. Lowering never fails: an entry removed, a count lowered, a reason that became `debt`, one exception reworded as another. The answer names the base and lists what grew. Exits 0 when nothing fails; 1 when something does, growth included; 2 when stdin holds no Oxlint report, the report covers other files than git lists, the baseline is missing or cannot be read, or `--base` names no commit or its baseline cannot be read, or is given where git does not answer. Never writes a file. Where git does not answer in the folder (it is in no work tree, or git does not run), `--base` may be left out: `check` then compares with no base and its answer says why; given there, it is refused with 2.",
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
      "The commit whose committed oxlint-baseline.json is lowered, for example `--base HEAD`. Required: `prune` reads the baselines git committed, so where git does not answer it is refused, `--base` given or not. HEAD's still caps the result: a base other than HEAD can only lower the file further, never restore what HEAD no longer accepts",
  }),
});

const pruneCommand = (inputs: OxlintInputs): Command<never, GitPresence> =>
  defineCommand.expecting<GitPresence>()({
    name: "prune",
    summary: "Rewrite oxlint-baseline.json from the base's, lowered to what the code has",
    help: "Reads Oxlint's JSON report on stdin and the oxlint-baseline.json committed at the base and at HEAD, never the working copy: lowers each entry of the base's to the least of its count, HEAD's (0 when HEAD has no such entry) and what the code has, drops those lowered to 0, keeps every reason, adds or raises nothing, and overwrites oxlint-baseline.json with the result, so that an entry added since the base is erased and one HEAD no longer accepts stays dropped. Exits 0 once written, whatever is past, which is `holdline oxlint check`'s to report; 2 when stdin holds no Oxlint report, the report covers other files than git lists, or the base names no commit, or the base or HEAD holds no baseline that can be read, or git does not answer in the folder, and nothing is written then.",
    examples: [`${PIPE} prune --base HEAD`],
    input: { flags: reject(PruneFlags) },
    output: reject(Answer),
    exits: {},
    verdicts,
    run: ({ input, preflight }) =>
      Effect.flatMap(pruneBase(preflight, input.flags.base), (based) =>
        based.ok
          ? Effect.flatMap(prune(inputs.prune(based.base)), answeredWith(inputs))
          : Effect.flatMap(refuse("prune", based.refusal), answeredWith(inputs)),
      ),
    render,
    notes: refusalNote,
  });

/** `raise`'s options. */
const RaiseFlags = Schema.Struct({
  reason: Schema.optionalKey(
    Schema.String.check(
      Schema.isPattern(
        /\S/u,
        refusalMessage(() => "needs a text"),
      ),
    ),
  ).annotateKey({
    identifier: "text",
    description:
      "The reason of every added entry, in place of `debt` or its directives' own; a raised entry keeps its reason. Not empty",
  }),
});

const raiseCommand = (inputs: OxlintInputs): Command<never, GitPresence> =>
  defineCommand.expecting<GitPresence>()({
    name: "raise",
    summary: "Raise the oxlint-baseline.json committed at HEAD to what the code has",
    help: "Reads Oxlint's JSON report on stdin and the oxlint-baseline.json committed at HEAD, after a rule is turned on: adds an entry for each file, rule and kind past it, with the reason `debt`, the reason its directives give after ` -- `, or `--reason`, raises each count below what the code has, keeps every entry and its reason, and names the entries found 0 times, which `prune` drops once the raise is on the base. Writes oxlint-baseline.json over a working copy that holds HEAD's entries, leaves one that already holds the raise as it is, and refuses one that holds anything else. Ends with the command that commits the file alone. Exits 0 once written or left untouched; 1 when a directive names no rule, which no entry accepts (the rest is written); 2 when stdin holds no Oxlint report, the report covers other files than git lists, HEAD holds no baseline that can be read, the working copy differs from both HEAD's and the raise, or git does not answer in the folder, and nothing is written then; 64 on an empty `--reason`. Never stages or commits.",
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
