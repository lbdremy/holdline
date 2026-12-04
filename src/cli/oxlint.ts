// `holdline oxlint`: the commands that hold Oxlint's findings against oxlint-baseline.json, each
// wiring the adapters to its use case of the core. A command reads Oxlint's report on stdin through
// its adapter, not the runner's stdin source, so that a missing or broken report is refused with 2,
// its own code, and never with the program's 64. Each answers one `check-answer` for every outcome:
// the stamped document under `--json`, the verdict's lines and a refusal's sentence without; its
// verdicts pick the exit, 1 for a failure found and 2 for a refusal.
import { Effect, Schema } from "effect";
import { baselineExists, writeBaseline } from "../adapters/baselineFile.js";
import { readComments } from "../adapters/comments.js";
import { listedFiles } from "../adapters/listedFiles.js";
import { readStdin } from "../adapters/stdin.js";
import { defineCommand, defineGroup, reject } from "../commands/contract/index.js";
import { checkAnswer } from "../contracts/checkAnswer.js";
import type { CheckAnswer } from "../contracts/checkAnswer.js";
import { holdline } from "../contracts/holdline.js";
import { init } from "../core/oxlint/index.js";
import type { Decision } from "../core/oxlint/index.js";
import { refusalNote, renderAnswer } from "./oxlintText.js";

/** The answer as the commands print it: a `check-answer`, `$schema` first. */
const Answer = Schema.Struct({ $schema: Schema.String, ...checkAnswer.shape.fields });

/** How the commands are called, the report piped from Oxlint. */
const PIPE = "{ oxlint -f json . || true; } | holdline oxlint";

/** The stamped answer of a decision, once its baseline is written, when it has one. */
const answered = ({ answer, write }: Decision): Effect.Effect<typeof Answer.Type> =>
  Effect.as(write === null ? Effect.void : writeBaseline(write), {
    $schema: holdline.parse["check-answer"].url,
    ...answer,
  });

/** Whether a run that was not refused found a failure: something past, stale, without a reason or
 *  ruleless. False on a refused run, so that the verdict 1, tried first, leaves it to 2. */
const failed = (answer: CheckAnswer): boolean =>
  answer.refused === undefined &&
  [answer.past, answer.stale, answer.unreasoned, answer.ruleless].some((list) => list.length > 0);

const verdicts = {
  1: failed,
  2: (answer: CheckAnswer): boolean => answer.refused !== undefined,
};

const initCommand = defineCommand({
  name: "init",
  summary: "Write oxlint-baseline.json from Oxlint's report, once",
  help: "Reads Oxlint's JSON report on stdin and writes oxlint-baseline.json: one entry per file, rule and kind the code has today, with its count and the reason `debt`, or the reason its directives give after ` -- `. Exits 0 once written; 1 when a directive names no rule, which no entry accepts; 2 when stdin holds no Oxlint report, the report covers other files than git lists, or the baseline exists, and nothing is written then.",
  examples: [`${PIPE} init`],
  input: {},
  output: reject(Answer),
  exits: {},
  verdicts,
  run: () =>
    Effect.flatMap(
      init({
        stdin: readStdin,
        listed: () => listedFiles(),
        baselineExists: () => baselineExists(),
        comments: (files) => readComments(files),
      }),
      answered,
    ),
  render: renderAnswer,
  notes: refusalNote,
});

/** The `oxlint` group. */
export const oxlint = defineGroup({
  name: "oxlint",
  summary: "Holds Oxlint's findings against oxlint-baseline.json",
  commands: [initCommand],
});
