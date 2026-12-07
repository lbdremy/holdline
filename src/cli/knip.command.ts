// `holdline knip`: the commands that hold Knip's findings against knip-baseline.json, each calling
// its use case of the core with the inputs the composition (knip.composition.ts) gives it for the
// call's `--report` values. A command reads the reports holdline's reporter wrote, on stdin or from
// the files `--report` names, through its inputs, not the runner's stdin source, so that a missing
// or broken report is refused with 2, its own code, and never with the program's 64; only `--report
// -` given twice is the call's refusal, 64. Each answers one `knip-answer` for every outcome: the
// stamped document under `--json`, the verdict's lines and a refusal's sentence without; the exit
// is derived from it in verdicts.contract.ts, the same for every command.
import { Effect, Schema } from "effect";
import { defineCommand, defineGroup, reject } from "../commands/contract/index.js";
import type { Command, Group } from "../commands/contract/index.js";
import { check, init } from "../core/knip/index.js";
import type { CheckInputs, Decision, InitInputs } from "../core/knip/index.js";
import { knipRefusalNote, renderKnipAnswer } from "./knip.render.js";
import { KnipAnswerOutput, stampedKnip, verdicts } from "./verdicts.contract.js";

/** What the composition gives the `knip` commands: each use case's inputs for the call's
 *  `--report` values, and how a decided baseline is written. */
export interface KnipInputs {
  readonly check: (reports: readonly string[]) => CheckInputs;
  readonly init: (reports: readonly string[]) => InitInputs;
  readonly writeBaseline: (text: string) => Effect.Effect<void>;
}

/** holdline's reporter, as Knip loads it. */
const REPORTER = "knip --no-exit-code --reporter holdline/knip-reporter";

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
        "A report holdline's reporter wrote, by its path; `-` names stdin. Repeatable: the reports are compared as one. Without it, stdin holds the one report",
    }),
});

/** The stamped answer of a decision, once `writeBaseline` has written its baseline, when it has
 *  one. */
const answeredWith =
  ({ writeBaseline }: Pick<KnipInputs, "writeBaseline">) =>
  ({ answer, write }: Decision): Effect.Effect<typeof KnipAnswerOutput.Type> =>
    Effect.as(write === null ? Effect.void : writeBaseline(write), stampedKnip(answer));

const checkCommand = (inputs: KnipInputs): Command<never, unknown> =>
  defineCommand({
    name: "check",
    summary: "Compare Knip's reports with knip-baseline.json; write nothing",
    help: "Reads the reports holdline's Knip reporter wrote, on stdin or from the files `--report` names (`-` naming stdin), merges them so that each finding counts once, and holds them against the entries of knip-baseline.json, keyed by file, issue type and name: every finding no entry holds, every entry of a reported issue type no finding matches any more (removed by `holdline knip prune`), every entry without a reason, and every configuration hint, which fails whatever the baseline holds. Exits 0 when nothing fails; 1 when something does; 2 when a report is missing, cannot be read or is not holdline's Knip report, when the baseline is missing, cannot be read or holds two entries for a file, issue type and name, or when an entry's issue type is reported by no report given. Never writes a file.",
    examples: [
      `${REPORTER} | holdline knip check`,
      "knip --production --strict --no-exit-code --reporter holdline/knip-reporter | holdline knip check --report reports/knip-default.json --report -",
    ],
    input: { flags: reject(ReportFlags) },
    output: reject(KnipAnswerOutput),
    exits: {},
    verdicts,
    run: ({ input }) =>
      Effect.flatMap(check(inputs.check(input.flags.report)), answeredWith(inputs)),
    render: renderKnipAnswer,
    notes: knipRefusalNote,
  });

const initCommand = (inputs: KnipInputs): Command<never, unknown> =>
  defineCommand({
    name: "init",
    summary: "Write knip-baseline.json from Knip's reports, once",
    help: "Reads the reports holdline's Knip reporter wrote, on stdin or from the files `--report` names (`-` naming stdin), merges them so that each finding counts once, and writes knip-baseline.json: one entry per finding, by file, issue type and name, with the reason `debt`. Exits 0 once written; 2 when a report is missing, cannot be read or is not holdline's Knip report, when a report holds a configuration hint (fix Knip's configuration first), or when the baseline exists, and nothing is written then.",
    examples: [
      `${REPORTER} | holdline knip init`,
      "knip --production --strict --no-exit-code --reporter holdline/knip-reporter | holdline knip init --report reports/knip-default.json --report -",
    ],
    input: { flags: reject(ReportFlags) },
    output: reject(KnipAnswerOutput),
    exits: {},
    verdicts,
    run: ({ input }) => Effect.flatMap(init(inputs.init(input.flags.report)), answeredWith(inputs)),
    render: renderKnipAnswer,
    notes: knipRefusalNote,
  });

/** The `knip` group, its commands run with the inputs the composition gives. */
export const knipGroup = (inputs: KnipInputs): Group<never, unknown> =>
  defineGroup({
    name: "knip",
    summary: "Holds Knip's findings against knip-baseline.json",
    commands: [checkCommand(inputs), initCommand(inputs)],
  });
