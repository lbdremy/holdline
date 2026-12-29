// `holdline knip`: the commands that hold Knip's findings against knip-baseline.json, each calling
// its use case of the core with the inputs the composition (knip.composition.ts) gives it for the
// call's `--report` values. A command reads the reports holdline's reporter wrote, on stdin or from
// the files `--report` names, through its inputs, not the runner's stdin source, so that a missing
// or broken report is refused with 2, its own code, and never with the program's 64; only `--report
// -` given twice is the call's refusal, 64. Each answers one `knip-answer` for every outcome: the
// stamped document under `--json`, the verdict's lines and a refusal's sentence without; the exit
// is derived from it in verdicts.contract.ts. Only `check` can answer 1; `init`, `prune` and
// `raise` answer 0 or 2.
import { Effect, Schema } from "effect";
import { defineCommand, defineGroup, reject } from "../commands/contract/index.js";
import type { Command, Group } from "../commands/contract/index.js";
import type { CheckBase, GitPresence } from "../core/baseline/index.js";
import { check, init, prune, raise, refuse } from "../core/knip/index.js";
import type {
  CheckInputs,
  Decision,
  InitInputs,
  PruneInputs,
  RaiseInputs,
} from "../core/knip/index.js";
import { checkBase, headBase, pruneBase } from "./base.command.js";
import { knipRefusalNote, renderKnipAnswer } from "./knip.render.js";
import { RaiseFlags } from "./reason.contract.js";
import { KnipAnswerOutput, refusedOnly, stampedKnip, verdicts } from "./verdicts.contract.js";

/** What the composition gives the `knip` commands: each use case's inputs for the call's
 *  `--report` values, and how a decided baseline is written. */
export interface KnipInputs {
  readonly check: (reports: readonly string[], base: CheckBase) => CheckInputs;
  readonly prune: (reports: readonly string[], base: string) => PruneInputs;
  readonly init: (reports: readonly string[]) => InitInputs;
  readonly raise: (reports: readonly string[], reason: string | null) => RaiseInputs;
  readonly writeBaseline: (text: string) => Effect.Effect<void>;
}

/** holdline's reporter, as Knip loads it. */
const REPORTER = "knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter";

const STDIN_TWICE = "--report - is given twice; stdin holds one report";

/** The options every Knip command takes. */
const ReportFlags = Schema.Struct({
  report: Schema.Array(Schema.String)
    .check(
      Schema.makeFilter((reports) =>
        reports.filter((report) => report === "-").length <= 1 ? undefined : STDIN_TWICE,
      ),
    )
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed([])))
    .annotateKey({
      identifier: "file",
      description:
        "A report that holdline's reporter wrote, given by its path. A `-` names stdin. The flag can be repeated, and the reports are then compared as one. Without it, stdin holds the one report",
    }),
});

/** `check`'s options: the reports, and the base. */
const CheckFlags = Schema.Struct({
  ...ReportFlags.fields,
  base: Schema.optionalKey(Schema.String).annotateKey({
    identifier: "ref",
    description:
      "The commit whose committed knip-baseline.json the working copy's file is compared with, for example `--base origin/main`. It is required where git answers. Where git does not answer, because the folder is in no work tree or git does not run, leave it out, and `check` compares with no base",
  }),
});

/** `prune`'s options: the reports, and the base. */
const PruneFlags = Schema.Struct({
  ...ReportFlags.fields,
  base: Schema.optionalKey(Schema.String).annotateKey({
    identifier: "ref",
    description:
      "The commit whose committed knip-baseline.json is pruned, for example `--base HEAD`. It is required, because `prune` reads the baselines that git committed. So where git does not answer, `prune` is refused, whether `--base` is given or not. HEAD's baseline still caps the result. A base other than HEAD can only shrink the file further, and it never restores what HEAD no longer accepts",
  }),
});

/** `raise`'s options: the reports, and the reason of the added entries. */
const KnipRaiseFlags = Schema.Struct({
  ...ReportFlags.fields,
  ...RaiseFlags.fields,
});

/** The stamped answer of a decision, once `writeBaseline` has written its baseline, when it has
 *  one. */
const answeredWith =
  ({ writeBaseline }: Pick<KnipInputs, "writeBaseline">) =>
  ({ answer, write }: Decision): Effect.Effect<typeof KnipAnswerOutput.Type> =>
    Effect.as(write === null ? Effect.void : writeBaseline(write), stampedKnip(answer));

const checkCommand = (inputs: KnipInputs): Command<never, GitPresence> =>
  defineCommand.expecting<GitPresence>()({
    name: "check",
    summary: "Compare Knip's reports with knip-baseline.json; write nothing",
    help: [
      "Reads the reports that holdline's Knip reporter wrote, on stdin or from the files that `--report` names. A `-` names stdin. It merges them, so that each finding counts once. It never writes a file.",
      "It holds the findings against the entries of knip-baseline.json, which are keyed by file, issue type and name. The check fails on every finding that no entry holds, and on every entry without a reason. It also fails on every entry of a reported issue type that no finding matches any more. `holdline knip prune` removes such an entry. Every configuration hint fails too, whatever the baseline holds.",
      "It also reads the knip-baseline.json committed at `--base`, and names that base in its answer. It fails on what the baseline has grown since that base. The baseline grows through an entry that the base does not hold, or through an entry whose reason was `debt` and is now an exception. A base without the file counts as an empty baseline, and lowering never fails.",
      "Git may not answer in the folder, because the folder is in no work tree or git does not run. There, `--base` may be left out, and `check` then compares with no base and says why in its answer. Given there, `--base` is refused with exit code 2.",
      "Exit codes:",
      "- 0: nothing fails.\n- 1: something fails.\n- 2, when:\n  - a report is missing, cannot be read, or is not holdline's Knip report\n  - a report comes from a Knip run that could not load a configuration file\n  - no report given had Knip's configuration hints. A `--production` run gives none, so give the default run's report too\n  - the baseline is missing, cannot be read, or holds two entries for the same file, issue type and name\n  - an entry's issue type is reported by no report given\n  - `--base` names no commit, or its baseline cannot be read\n  - `--base` is given where git does not answer",
    ].join("\n\n"),
    examples: [
      `${REPORTER} | holdline knip check --base origin/main`,
      "knip --production --strict --no-exit-code --reporter @lbdremy/holdline/knip-reporter | holdline knip check --report reports/knip-default.json --report - --base origin/main",
    ],
    input: { flags: reject(CheckFlags) },
    output: reject(KnipAnswerOutput),
    exits: {},
    verdicts,
    run: ({ input, preflight }) =>
      Effect.flatMap(checkBase(preflight, input.flags.base), (based) =>
        based.ok
          ? Effect.flatMap(
              check(inputs.check(input.flags.report, based.base)),
              answeredWith(inputs),
            )
          : Effect.flatMap(refuse("check", based.refusal), answeredWith(inputs)),
      ),
    render: renderKnipAnswer,
    notes: knipRefusalNote,
  });

const pruneCommand = (inputs: KnipInputs): Command<never, GitPresence> =>
  defineCommand.expecting<GitPresence>()({
    name: "prune",
    summary: "Rewrite knip-baseline.json from the base's, without the entries nothing matches",
    help: [
      "Reads the reports that holdline's Knip reporter wrote, on stdin or from the files that `--report` names. A `-` names stdin. It also reads the knip-baseline.json committed at the base and at HEAD. It never reads the working copy's file.",
      "It drops each entry of the base's file that HEAD does not hold. It also drops each entry of a reported issue type that no finding matches any more. It keeps every reason and never adds an entry.",
      "It then overwrites knip-baseline.json with the result, so an entry added since the base is erased.",
      "Exit codes:",
      "- 0: the file is written, even when the code still goes past it. Reporting that is `holdline knip check`'s job.\n- 2, and nothing is written, when:\n  - a report is missing, cannot be read, or is not holdline's Knip report\n  - a report comes from a Knip run that could not load a configuration file\n  - no report given had Knip's configuration hints. A `--production` run gives none, so give the default run's report too\n  - a report holds a configuration hint. Fix Knip's configuration first\n  - the base names no commit\n  - the base or HEAD holds no baseline that can be read\n  - an entry's issue type is reported by no report given\n  - git does not answer in the folder",
    ].join("\n\n"),
    examples: [
      `${REPORTER} | holdline knip prune --base HEAD`,
      "knip --production --strict --no-exit-code --reporter @lbdremy/holdline/knip-reporter | holdline knip prune --report reports/knip-default.json --report - --base HEAD",
    ],
    input: { flags: reject(PruneFlags) },
    output: reject(KnipAnswerOutput),
    exits: {},
    verdicts: refusedOnly,
    run: ({ input, preflight }) =>
      Effect.flatMap(pruneBase(preflight, input.flags.base), (based) =>
        based.ok
          ? Effect.flatMap(
              prune(inputs.prune(input.flags.report, based.base)),
              answeredWith(inputs),
            )
          : Effect.flatMap(refuse("prune", based.refusal), answeredWith(inputs)),
      ),
    render: renderKnipAnswer,
    notes: knipRefusalNote,
  });

const raiseCommand = (inputs: KnipInputs): Command<never, GitPresence> =>
  defineCommand.expecting<GitPresence>()({
    name: "raise",
    summary: "Raise the knip-baseline.json committed at HEAD to what Knip reports",
    help: [
      "Reads the reports that holdline's Knip reporter wrote, on stdin or from the files that `--report` names. A `-` names stdin. It also reads the knip-baseline.json committed at HEAD. Run it after a stricter setting is turned on.",
      "It adds an entry for each finding that the baseline does not hold, with the reason `debt` or the one that `--reason` gives. It keeps every entry and its reason. It names the entries that no finding matches any more, which `prune` drops once the raise is on the base.",
      "It writes knip-baseline.json when the working copy's file holds HEAD's entries. When that file already holds the raise, it leaves it as it is. When the file holds anything else, it refuses. When it changed the file, it ends with the command that commits that file alone. It never stages or commits anything itself.",
      "Exit codes:",
      "- 0: the file is written, or left as it is.\n- 2, and nothing is written, when:\n  - a report is missing, cannot be read, or is not holdline's Knip report\n  - a report comes from a Knip run that could not load a configuration file\n  - no report given had Knip's configuration hints. A `--production` run gives none, so give the default run's report too\n  - a report holds a configuration hint. Fix Knip's configuration first\n  - HEAD holds no baseline that can be read\n  - an entry's issue type is reported by no report given\n  - the working copy's file differs from both HEAD's and the raise\n  - git does not answer in the folder\n- 64: `--reason` is empty.",
    ].join("\n\n"),
    examples: [
      "knip --production --strict --no-exit-code --reporter @lbdremy/holdline/knip-reporter | holdline knip raise --report reports/knip-default.json --report -",
    ],
    input: { flags: reject(KnipRaiseFlags) },
    output: reject(KnipAnswerOutput),
    exits: {},
    verdicts: refusedOnly,
    run: ({ input, preflight }) => {
      const based = headBase(preflight);
      return based.ok
        ? Effect.flatMap(
            raise(inputs.raise(input.flags.report, input.flags.reason ?? null)),
            answeredWith(inputs),
          )
        : Effect.flatMap(refuse("raise", based.refusal), answeredWith(inputs));
    },
    render: renderKnipAnswer,
    notes: knipRefusalNote,
  });

const initCommand = (inputs: KnipInputs): Command<never, unknown> =>
  defineCommand({
    name: "init",
    summary: "Write knip-baseline.json from Knip's reports, once",
    help: [
      "Reads the reports that holdline's Knip reporter wrote, on stdin or from the files that `--report` names. A `-` names stdin. It merges them, so that each finding counts once.",
      "It then writes knip-baseline.json, with one entry for each finding, by file, issue type and name. Each entry has the reason `debt`.",
      "Exit codes:",
      "- 0: the baseline is written.\n- 2, and nothing is written, when:\n  - a report is missing, cannot be read, or is not holdline's Knip report\n  - a report comes from a Knip run that could not load a configuration file\n  - no report given had Knip's configuration hints. A `--production` run gives none, so give the default run's report too\n  - a report holds a configuration hint. Fix Knip's configuration first\n  - the baseline already exists",
    ].join("\n\n"),
    examples: [
      `${REPORTER} | holdline knip init`,
      "knip --production --strict --no-exit-code --reporter @lbdremy/holdline/knip-reporter | holdline knip init --report reports/knip-default.json --report -",
    ],
    input: { flags: reject(ReportFlags) },
    output: reject(KnipAnswerOutput),
    exits: {},
    verdicts: refusedOnly,
    run: ({ input }) => Effect.flatMap(init(inputs.init(input.flags.report)), answeredWith(inputs)),
    render: renderKnipAnswer,
    notes: knipRefusalNote,
  });

/** The `knip` group, its commands run with the inputs the composition gives. */
export const knipGroup = (inputs: KnipInputs): Group<never, GitPresence> =>
  defineGroup({
    name: "knip",
    summary: "Holds Knip's findings against knip-baseline.json",
    commands: [
      checkCommand(inputs),
      pruneCommand(inputs),
      raiseCommand(inputs),
      initCommand(inputs),
    ],
  });
