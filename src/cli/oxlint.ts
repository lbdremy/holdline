// `holdline oxlint`: the commands that hold Oxlint's findings against oxlint-baseline.json, each
// wiring the adapters to its use case of the core. A command reads Oxlint's report on stdin through
// its adapter, not the runner's stdin source, so that a missing or broken report is refused with 2,
// its own code, and never with the program's 64. Each answers one `check-answer` for every outcome:
// the stamped document under `--json`, the verdict's lines and a refusal's sentence without; the
// exit is derived from it in verdicts.ts, the same for every command.
import { Effect } from "effect";
import { baselineExists, readBaseline, writeBaseline } from "../adapters/baselineFile.js";
import { readComments } from "../adapters/comments.js";
import { listedFiles } from "../adapters/listedFiles.js";
import { readStdin } from "../adapters/stdin.js";
import { defineCommand, defineGroup, reject } from "../commands/contract/index.js";
import { holdline } from "../contracts/holdline.js";
import { check, init } from "../core/oxlint/index.js";
import type { Decision } from "../core/oxlint/index.js";
import { refusalNote, renderAnswer } from "./oxlintText.js";
import { Answer, verdicts } from "./verdicts.js";

/** How the commands are called, the report piped from Oxlint. */
const PIPE =
  "{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint";

/** The stamped answer of a decision, once its baseline is written, when it has one. */
const answered = ({ answer, write }: Decision): Effect.Effect<typeof Answer.Type> =>
  Effect.as(write === null ? Effect.void : writeBaseline(write), {
    $schema: holdline.parse["check-answer"].url,
    ...answer,
  });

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

const checkCommand = defineCommand({
  name: "check",
  summary: "Compare Oxlint's report on stdin with oxlint-baseline.json; write nothing",
  help: "Reads Oxlint's JSON report on stdin and compares what the code has with oxlint-baseline.json: every count past the baseline, every entry above what the code has (lowered by `holdline oxlint prune`), every entry without a reason and every directive that names no rule. Exits 0 when nothing fails; 1 when something does; 2 when stdin holds no Oxlint report, the report covers other files than git lists, or the baseline is missing or cannot be read. Never writes a file.",
  examples: [`${PIPE} check`],
  input: {},
  output: reject(Answer),
  exits: {},
  verdicts,
  run: () =>
    Effect.flatMap(
      check({
        stdin: readStdin,
        listed: () => listedFiles(),
        baselineText: () => readBaseline(),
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
  commands: [checkCommand, initCommand],
});
