// Every conformance case's command, run without `--json`, answers with the exit code it answers
// with `--json`, and its messages on err are text, not JSON lines. Out is compared only for a
// command that renders text (it declares `render` and writes no document): its answer without
// `--json` is not the JSON it writes with `--json`. A document is written as itself, and the record
// of a file written with `--out` and the encoded output of a command that renders no text are
// written the same in both modes, by the library's design. Each case runs twice through
// Commander's runner: as written, then with `--json` taken out of every call that carries it. The calls are paired by their order; the
// verdicts are not read, since a case's own checks expect the JSON answer.
//
// One call is set apart: the one `--json` itself refuses, because the command would ask a person
// (it prompts, or hands the terminal over). Without `--json` that call runs, by the library's
// design; the cases that make one are listed below, so that a new one is seen.
import { Effect } from "effect";
import * as Schema from "effect/Schema";
import { describe, expect, test } from "vitest";
import { runner } from "../../commander/index.js";
import type { Command, ExitCode, Program, Runner } from "../command.js";
import { fullName } from "../shapes.js";
import { cases } from "./cases.js";

const JSON_FLAG = "--json";

/** One call a case made: whether it asked for JSON, the code it ended with, what it wrote on out
 *  and on err, and whether the command it called renders text. */
interface Call {
  readonly json: boolean;
  readonly code: ExitCode;
  readonly out: string;
  readonly err: string;
  readonly rendersText: boolean;
}

/** The command `argv` calls: the one whose full name its first words are, the longest. */
function commandCalled<R>(program: Program<R>, argv: readonly string[]): Command<R> | undefined {
  const called = program.commands.filter((command) =>
    fullName(command).every((name, index) => argv[index] === name),
  );
  return called.toSorted((a, b) => fullName(b).length - fullName(a).length)[0];
}

/** Whether a command answers text of its own: it declares `render` and writes no document. */
const rendersText = <R>(command: Command<R> | undefined): boolean =>
  command?.render !== undefined &&
  command.document === undefined &&
  command.writesDocument === undefined;

/** Commander's runner, each call recorded; with `text`, `--json` is taken out of the call. */
function recordingRunner(text: boolean, calls: Call[]): Runner {
  return {
    run: (program, io) => {
      const json = io.argv.includes(JSON_FLAG);
      const argv = text ? io.argv.filter((each) => each !== JSON_FLAG) : io.argv;
      const renders = rendersText(commandCalled(program, argv));
      let out = "";
      let err = "";
      const outWritten = (each: string) =>
        Effect.sync(() => {
          out += each;
        }).pipe(Effect.andThen(io.out(each)));
      const errWritten = (each: string) =>
        Effect.sync(() => {
          err += each;
        }).pipe(Effect.andThen(io.err(each)));
      return runner.run(program, { ...io, argv, out: outWritten, err: errWritten }).pipe(
        Effect.tap((code) =>
          Effect.sync(() => {
            calls.push({ json, code, out, err, rendersText: renders });
          }),
        ),
      );
    },
  };
}

/** The refused line `--json` itself answers: the call is refused because of the flag. */
const RefusedForJson = Schema.Struct({
  kind: Schema.Literal("refused"),
  source: Schema.Literal("flags"),
  path: Schema.Tuple([Schema.Literal("json")]),
});
const isRefusedForJson = Schema.is(RefusedForJson);

function parsedLine(line: string): unknown {
  try {
    const parsed: unknown = JSON.parse(line);
    return parsed;
  } catch {
    return undefined;
  }
}

/** Whether one of the lines of `text` is a JSON object or array. */
const holdsJsonLine = (text: string): boolean =>
  text.split("\n").some((line) => {
    const parsed = parsedLine(line);
    return typeof parsed === "object" && parsed !== null;
  });

/** Whether `text` is one JSON value, as `--json` writes an output (pretty-printed or not). */
const isJson = (text: string): boolean => text.trim() !== "" && parsedLine(text) !== undefined;

/** Whether `--json` refused the call for itself, by the lines it wrote on err. */
const refusedForJson = (call: Call): boolean =>
  call.err.split("\n").some((line) => isRefusedForJson(parsedLine(line)));

/** The calls a case makes, run as written (`text` false) or without `--json` (`text` true). */
async function callsOf(
  check: (runner: Runner) => Effect.Effect<unknown>,
  text: boolean,
): Promise<readonly Call[]> {
  const calls: Call[] = [];
  await Effect.runPromise(Effect.exit(Effect.suspend(() => check(recordingRunner(text, calls)))));
  return calls;
}

interface Paired {
  readonly id: string;
  /** For each call made with `--json` and answered, its code with `--json` and without. */
  readonly codes: ReadonlyArray<{ readonly json: ExitCode; readonly text: ExitCode | undefined }>;
  /** For each call made with `--json` and answered, whether the same call without `--json` is
   *  missing or wrote a JSON line on err. */
  readonly textHoldsJson: ReadonlyArray<boolean>;
  /** For each call made with `--json` and answered with JSON on out by a command that renders
   *  text, whether the same call without `--json` wrote that same JSON on out. */
  readonly textOutIsJson: ReadonlyArray<boolean>;
  /** How many calls made with `--json` and answered wrote a JSON line on err. */
  readonly jsonLines: number;
  /** How many calls `--json` refused for itself. */
  readonly refusedForJson: number;
}

async function paired(id: string, check: (runner: Runner) => Effect.Effect<unknown>) {
  const asWritten = await callsOf(check, false);
  const withoutJson = await callsOf(check, true);
  const jsonCalls = asWritten
    .map((call, index) => ({ call, text: withoutJson[index] }))
    .filter(({ call }) => call.json);
  const answered = jsonCalls.filter(({ call }) => !refusedForJson(call));
  const result: Paired = {
    id,
    codes: answered.map(({ call, text }) => ({ json: call.code, text: text?.code })),
    textHoldsJson: answered.map(({ text }) => text === undefined || holdsJsonLine(text.err)),
    textOutIsJson: answered
      .filter(({ call }) => call.rendersText && isJson(call.out))
      .map(({ call, text }) => text === undefined || text.out === call.out),
    jsonLines: answered.filter(({ call }) => holdsJsonLine(call.err)).length,
    refusedForJson: jsonCalls.length - answered.length,
  };
  return result;
}

const all = await Promise.all(cases.map(({ id, check }) => paired(id, check)));
const answeredCases = all.filter((each) => each.codes.length > 0);

describe("a conformance case's command run without --json", () => {
  test("the suite has cases that call with --json", () => {
    expect(answeredCases.length).toBeGreaterThan(0);
  });

  test("the suite has cases whose --json calls write message lines on err", () => {
    expect(answeredCases.filter(({ jsonLines }) => jsonLines > 0).length).toBeGreaterThan(0);
  });

  test.each(answeredCases)("$id answers with the exit code it answers with --json", ({ codes }) => {
    expect(codes.map(({ text }) => text)).toStrictEqual(codes.map(({ json }) => json));
  });

  test.each(answeredCases)(
    "$id writes its messages as text, not JSON lines",
    ({ textHoldsJson }) => {
      expect(textHoldsJson).not.toContain(true);
    },
  );

  const renderingCases = answeredCases.filter(({ textOutIsJson }) => textOutIsJson.length > 0);

  test("the suite has cases whose command renders text, answered with JSON under --json", () => {
    expect(renderingCases.length).toBeGreaterThan(0);
  });

  test.each(renderingCases)(
    "$id answers its rendered text on out, not the JSON it writes with --json",
    ({ textOutIsJson }) => {
      expect(textOutIsJson).not.toContain(true);
    },
  );

  test("is set apart only where --json refuses a command that would ask a person", () => {
    expect(all.filter((each) => each.refusedForJson > 0).map(({ id }) => id)).toStrictEqual([
      "exits.handed-over",
      "json.prompting-refused",
      "json.prompting-remedy",
    ]);
  });
});
