import { Data, Effect } from "effect";
import * as Schema from "effect/Schema";
import { describe, expect, test, vi } from "vitest";
import { runner } from "./index.js";
import {
  defineCommand,
  document,
  DocumentOutput,
  reject,
  strip,
  type ExitCode,
  type Inputs,
  type RunContext,
} from "../contract/index.js";
import { TodoNotFound } from "../testing/renameTodo.js";
import { call, memoryIo } from "./testing/memoryIo.js";
import { makeTodos, programOf, type RenameRun } from "./testing/todos.js";

const env = { TODOS_DB: "db" };
const rename = ["rename-todo", "t1", "--to", "one"];

/** The lines of stderr, each parsed. */
const lines = (err: ReadonlyArray<string>): ReadonlyArray<unknown> =>
  err
    .join("")
    .split("\n")
    .filter((each) => each !== "")
    .map((each): unknown => JSON.parse(each));

/** A run of `rename-todo` answering `effect`, whose value or error its types forbid: what only a bug
 *  makes. */
function runPastTypes(effect: Effect.Effect<unknown, unknown>): RenameRun;
function runPastTypes(effect: Effect.Effect<unknown, unknown>): unknown {
  return () => effect;
}

describe("--json", () => {
  test("writes the encoded output, two-space indented, and never renders", async () => {
    const render = vi.fn<(todo: { id: string; name: string }) => string>((todo) => todo.id);
    const todos = makeTodos({ render });
    const result = await call(todos.program, {
      argv: [...rename, "--json"],
      env,
    });
    expect(result.code).toBe(0);
    expect(result.out.join("")).toBe(`${JSON.stringify({ id: "t1", name: "one" }, null, 2)}\n`);
    expect(result.err).toStrictEqual([]);
    expect(render).not.toHaveBeenCalled();
  });

  test("is read anywhere after the command's name, and not after `--`", async () => {
    const before = await call(makeTodos().program, {
      argv: ["rename-todo", "--json", "t1", "--to", "one"],
      env,
    });
    expect(before.code).toBe(0);
    expect(before.out.join("")).toContain('"id": "t1"');

    // After `--` it is a positional argument: one too many for `rename-todo`.
    const after = await call(makeTodos().program, {
      argv: [...rename, "--", "--json"],
      env,
    });
    expect(after.code).toBe(2);
    expect(after.out).toStrictEqual([]);
    expect(after.err.join("")).toContain("too many arguments: --json");
  });

  test.each([
    { argv: ["rename-todo", "--help", "--json"] },
    { argv: ["list-todos", "--json", "-h"] },
  ])("leaves help and the version as text: $argv", async ({ argv }) => {
    const result = await call(makeTodos().program, { argv, env });
    expect(result.code).toBe(0);
    expect(result.out.join("")).toContain("Usage:");
    expect(result.err).toStrictEqual([]);
  });

  test("lists --json and --json-schema on a command's help", async () => {
    const result = await call(makeTodos().program, {
      argv: ["rename-todo", "--help"],
    });
    const text = result.out.join("");
    expect(text).toContain("--json ");
    expect(text).toContain("--json-schema");
  });

  test("writes a declared error as exactly one line with its code", async () => {
    const todos = makeTodos({
      run: () => Effect.fail(new TodoNotFound({ id: "t1" })),
    });
    const result = await call(todos.program, {
      argv: [...rename, "--json"],
      env,
    });
    expect(result.code).toBe(3);
    expect(result.out).toStrictEqual([]);
    expect(result.err).toStrictEqual([
      '{"kind":"error","error":"TodoNotFound","exit":3,"fields":{"id":"t1"},"written":[]}\n',
    ]);
  });

  test("writes an error no exit maps as a defect line", async () => {
    const todos = makeTodos({
      run: runPastTypes(Effect.fail(new NotFound({ id: "t1" }))),
    });
    const result = await call(todos.program, {
      argv: [...rename, "--json"],
      env,
    });
    expect(result.code).toBe(70);
    expect(result.out).toStrictEqual([]);
    const [only, ...rest] = lines(result.err);
    expect(rest).toStrictEqual([]);
    expect(only).toMatchObject({ kind: "defect", exit: 70 });
  });

  test("writes an unknown command as a refused line naming the word", async () => {
    const result = await call(makeTodos().program, {
      argv: ["frobnicate", "--json"],
      env,
    });
    expect(result.code).toBe(2);
    expect(result.out).toStrictEqual([]);
    expect(lines(result.err)).toStrictEqual([
      {
        kind: "refused",
        source: "command",
        path: ["frobnicate"],
        expected: "one of rename-todo, list-todos",
        text: "error: unknown command 'frobnicate'",
        exit: 2,
      },
    ]);
  });

  const refusals: ReadonlyArray<{
    readonly why: string;
    readonly argv: ReadonlyArray<string>;
    readonly source: string;
    readonly path: ReadonlyArray<string>;
  }> = [
    {
      why: "a missing argument",
      argv: ["rename-todo", "--to", "one"],
      source: "args",
      path: ["arg0"],
    },
    {
      why: "a missing option",
      argv: ["rename-todo", "t1"],
      source: "flags",
      path: ["--to"],
    },
    {
      why: "an unknown option",
      argv: [...rename, "--force"],
      source: "flags",
      path: ["force"],
    },
    {
      why: "too many arguments",
      argv: [...rename, "t2"],
      source: "args",
      path: ["arg1"],
    },
    {
      why: "an option given no value",
      argv: ["rename-todo", "t1", "--to"],
      source: "flags",
      path: ["--to"],
    },
  ];
  test.each(refusals)("writes $why as one refused line", async (refusal) => {
    const result = await call(makeTodos().program, {
      argv: [...refusal.argv, "--json"],
      env,
    });
    expect(result.code).toBe(2);
    expect(result.out).toStrictEqual([]);
    const found = lines(result.err);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      kind: "refused",
      source: refusal.source,
      path: refusal.path,
      exit: 2,
    });
    // The text is the one the call is refused with without --json.
    const plain = await call(makeTodos().program, {
      argv: refusal.argv,
      env,
    });
    expect(Reflect.get(Object(found[0]), "text")).toBe(plain.err.join("").replace(/\n$/, ""));
  });

  test("names an environment variable that does not decode by its name", async () => {
    const result = await call(makeTodos().program, {
      argv: [...rename, "--json"],
      env: {},
    });
    expect(result.code).toBe(2);
    expect(lines(result.err)).toMatchObject([
      { kind: "refused", source: "env", path: ["TODOS_DB"] },
    ]);
  });

  test("names a nested stdin key by its path, an array position as a number", async () => {
    const Doc = Schema.Struct({
      todos: Schema.Array(Schema.Struct({ id: Schema.String })),
    });
    const command = defineCommand({
      name: "load",
      summary: "load",
      input: { stdin: reject(Doc) },
      output: strip(Schema.String),
      exits: {},
      run: () => Effect.succeed("ok"),
    });
    const result = await call(programOf([command]), {
      argv: ["load", "--json"],
      stdin: JSON.stringify({ todos: [{ id: 1 }] }),
    });
    expect(result.code).toBe(2);
    expect(lines(result.err)).toMatchObject([
      { kind: "refused", source: "stdin", path: ["todos", 0, "id"] },
    ]);
  });

  test("writes the flag's own refusals as refused lines of stdin", async () => {
    const command = defineCommand({
      name: "audit",
      summary: "audit",
      input: {
        stdin: reject(Schema.Struct({ todos: Schema.Array(Schema.String) }), {
          flag: "request",
          required: true,
        }),
      },
      output: strip(Schema.String),
      exits: {},
      run: () => Effect.succeed("ok"),
    });
    const absent = await call(programOf([command]), {
      argv: ["audit", "--json"],
    });
    expect(absent.code).toBe(2);
    expect(lines(absent.err)).toMatchObject([
      { kind: "refused", source: "stdin", path: ["--request"] },
    ]);
    const terminal = await call(programOf([command]), {
      argv: ["audit", "--request", "--json"],
      stdinIsTerminal: true,
    });
    expect(terminal.code).toBe(2);
    expect(lines(terminal.err)).toMatchObject([
      { kind: "refused", source: "stdin", path: ["--request"] },
    ]);
    expect(terminal.stdinReads()).toBe(0);
  });

  test("writes a defect as one line with today's text", async () => {
    const dies = defineCommand({
      name: "dies",
      summary: "dies",
      input: {},
      exits: {},
      run: () => Effect.die(new Error("boom")),
    });
    const text = await call(programOf([dies]), { argv: ["dies"] });
    const json = await call(programOf([dies]), { argv: ["dies", "--json"] });
    expect(json.code).toBe(70);
    expect(json.out).toStrictEqual([]);
    expect(lines(json.err)).toStrictEqual([
      {
        kind: "defect",
        text: text.err.join("").replace(/\n$/, ""),
        exit: 70,
      },
    ]);
  });

  test("writes a defect for an output that does not encode, with nothing on stdout", async () => {
    const todos = makeTodos({
      run: runPastTypes(Effect.succeed({ id: 1 })),
    });
    const result = await call(todos.program, {
      argv: [...rename, "--json"],
      env,
    });
    expect(result.code).toBe(70);
    expect(result.out).toStrictEqual([]);
    expect(lines(result.err)).toMatchObject([{ kind: "defect", exit: 70 }]);
  });
});

class Broken extends Data.TaggedError("Broken")<{
  readonly count: bigint;
}> {}
class Writes extends Data.TaggedError("Writes")<{
  readonly written: string;
}> {}
class NotFound extends Data.TaggedError("NotFound")<{
  readonly id: string;
}> {}

/** A command whose run fails with `error`, mapped to 5. */
const failingBroken = (error: Broken) =>
  defineCommand({
    name: "fails",
    summary: "fails",
    input: {},
    exits: { Broken: 5 },
    run: () => Effect.fail(error),
  });

/** A command whose run fails with `error`, mapped to 5. */
const failingWrites = (error: Writes) =>
  defineCommand({
    name: "fails",
    summary: "fails",
    input: {},
    exits: { Writes: 5 },
    run: () => Effect.fail(error),
  });

describe("a declared error's fields under --json", () => {
  test("is a defect when a field JSON cannot encode (a bigint)", async () => {
    const result = await call(programOf([failingBroken(new Broken({ count: 1n }))]), {
      argv: ["fails", "--json"],
    });
    expect(result.code).toBe(70);
    const [only, ...rest] = lines(result.err);
    expect(rest).toStrictEqual([]);
    expect(only).toMatchObject({ kind: "defect", exit: 70 });
    expect(Reflect.get(Object(only), "text")).toContain("Broken");
  });

  test("is a defect when `written` is not an array of written-file records", async () => {
    const result = await call(programOf([failingWrites(new Writes({ written: "no" }))]), {
      argv: ["fails", "--json"],
    });
    expect(result.code).toBe(70);
    expect(lines(result.err)).toMatchObject([{ kind: "defect", exit: 70 }]);
  });

  test("keeps the text form as it was", async () => {
    const result = await call(programOf([failingWrites(new Writes({ written: "no" }))]), {
      argv: ["fails"],
    });
    expect(result.code).toBe(5);
    expect(result.err.join("")).toBe('Writes {"written":"no"}\n');
  });
});

const FORMAT = "https://example.test/schemas/doc/1.0.0.json";
const BYTES = `{\n  "$schema": "${FORMAT}",\n  "k": 1\n}\n`;

/** A command that answers a document, optionally one it writes, with notes beside it. */
function emitting(options: { readonly writes: boolean }) {
  const output = strip(Schema.Struct({ ...DocumentOutput.fields, k: Schema.Number }));
  const base = {
    name: "emit",
    summary: "emit a document",
    input: {},
    output,
    exits: {},
    run: () => Effect.succeed({ $schema: FORMAT, k: 1 }),
    document: () => document(BYTES, { format: FORMAT }),
    notes: () => "done",
  } as const;
  return options.writes ? defineCommand({ ...base, writesDocument: true }) : defineCommand(base);
}

describe("a document and --out", () => {
  test("writes the document's bytes as they are, and the notes after", async () => {
    const text = await call(programOf([emitting({ writes: false })]), {
      argv: ["emit"],
    });
    expect(text.out).toStrictEqual([BYTES]);
    expect(text.err).toStrictEqual(["done\n"]);
    const json = await call(programOf([emitting({ writes: false })]), {
      argv: ["emit", "--json"],
    });
    expect(json.out).toStrictEqual([BYTES]);
    expect(lines(json.err)).toStrictEqual([{ kind: "note", text: "done" }]);
  });

  test("takes --out only from a command that writes a document", async () => {
    const result = await call(programOf([emitting({ writes: false })]), {
      argv: ["emit", "--out", "a.json"],
    });
    expect(result.code).toBe(2);
    expect(result.err.join("")).toContain("unknown option '--out'");
  });

  test("writes the file and answers its record, which names the document's format", async () => {
    const result = await call(programOf([emitting({ writes: true })]), {
      argv: ["emit", "--out=a.json", "--json"],
    });
    expect(result.code).toBe(0);
    expect(result.fileWrites()).toStrictEqual({ "a.json": BYTES });
    const record: unknown = JSON.parse(result.out.join(""));
    expect(record).toMatchObject({ path: "a.json", format: FORMAT });
    expect(Reflect.get(Object(record), "digest")).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(lines(result.err)).toStrictEqual([{ kind: "note", text: "done" }]);
  });

  test("lists --out on the help of a command that writes a document", async () => {
    const result = await call(programOf([emitting({ writes: true })]), {
      argv: ["emit", "--help"],
    });
    expect(result.out.join("")).toContain("--out <path>");
  });

  test.each([
    { argv: ["emit", "--out"] },
    { argv: ["emit", "--out", "--json"] },
    { argv: ["emit", "--out="] },
  ])("refuses --out given no path: $argv", async ({ argv }) => {
    const result = await call(programOf([emitting({ writes: true })]), {
      argv,
    });
    expect(result.code).toBe(2);
    expect(result.fileWrites()).toStrictEqual({});
  });

  test("refuses --out given no path, as one refused line under --json", async () => {
    const json = await call(programOf([emitting({ writes: true })]), {
      argv: ["emit", "--out", "--json"],
    });
    expect(lines(json.err)).toMatchObject([{ kind: "refused", source: "flags", path: ["--out"] }]);
  });

  test("refuses a path it cannot write, as one refused line", async () => {
    const memory = memoryIo({
      argv: ["emit", "--out", "/nope/a.json", "--json"],
    });
    const io = {
      ...memory.io,
      writeFile: () => Effect.fail("no such directory"),
    };
    const run: Effect.Effect<ExitCode> = runner.run(programOf([emitting({ writes: true })]), io);
    const code = await Effect.runPromise(run);
    expect(code).toBe(2);
    expect(memory.out).toStrictEqual([]);
    expect(lines(memory.err)).toMatchObject([
      {
        kind: "refused",
        source: "flags",
        path: ["--out"],
        text: "error: --out: /nope/a.json: no such directory",
        exit: 2,
      },
    ]);
  });
});

describe("the names the runner owns", () => {
  test("stops the program, as a defect line under --json", async () => {
    const clash = defineCommand({
      name: "loud",
      summary: "declares --json",
      input: { flags: reject(Schema.Struct({ json: Schema.Boolean })) },
      output: strip(Schema.String),
      exits: {},
      run: () => Effect.succeed("x"),
    });
    const text = await call(programOf([clash]), { argv: ["loud"] });
    expect(text.code).toBe(70);
    expect(text.err).toStrictEqual(["error: loud declares --json, which the runner reserves\n"]);
    const json = await call(programOf([clash]), { argv: ["loud", "--json"] });
    expect(json.code).toBe(70);
    expect(lines(json.err)).toStrictEqual([
      {
        kind: "defect",
        text: "error: loud declares --json, which the runner reserves",
        exit: 70,
      },
    ]);
  });

  test("counts a stdin flag of a reserved name", async () => {
    const clash = defineCommand({
      name: "loud",
      summary: "binds --json-schema",
      input: {
        stdin: reject(Schema.Struct({}), { flag: "json-schema" }),
      },
      output: strip(Schema.String),
      exits: {},
      run: () => Effect.succeed("x"),
    });
    const result = await call(programOf([clash]), { argv: ["loud"] });
    expect(result.code).toBe(70);
    expect(result.err.join("")).toContain("--json-schema");
  });
});

// Gains carried for upstream under --json: progress notes, an error's text form, verdict codes.
describe("--json and the gains", () => {
  class Stalled extends Data.TaggedError("Stalled")<{ readonly step: number }> {}

  /** Reports two steps (the second on two lines), then fails with `Stalled` when told to. */
  const stepping = (fails: boolean) =>
    defineCommand({
      name: "steps",
      summary: "steps",
      input: {},
      output: strip(Schema.Struct({ done: Schema.Number })),
      exits: { Stalled: 6 },
      run: ({ progress }) =>
        Effect.gen(function* () {
          yield* progress("step one");
          yield* progress("step two\nstill two");
          if (fails) return yield* new Stalled({ step: 2 });
          return { done: 2 };
        }),
      texts: { Stalled: (error) => `stalled at step ${error.step}` },
      verdicts: { 1: (value) => value.done > 1 },
    });

  test("writes each progress line as a note line, before the output and its verdict", async () => {
    const memory = memoryIo({ argv: ["steps", "--json"] });
    const code = await Effect.runPromise(runner.run(programOf([stepping(false)]), memory.io));
    expect(code).toBe(1);
    expect(memory.err).toStrictEqual([
      `{"kind":"note","text":"step one"}\n`,
      `{"kind":"note","text":"step two"}\n{"kind":"note","text":"still two"}\n`,
    ]);
    expect(memory.out).toStrictEqual([`${JSON.stringify({ done: 2 }, null, 2)}\n`]);
  });

  test("writes progress as plain lines without --json", async () => {
    const result = await call(programOf([stepping(false)]), { argv: ["steps"] });
    expect(result.code).toBe(1);
    expect(result.err).toStrictEqual(["step one\n", "step two\nstill two\n"]);
  });

  test("writes a declared error as its error line alone, never its text", async () => {
    const json = await call(programOf([stepping(true)]), { argv: ["steps", "--json"] });
    expect(json.code).toBe(6);
    expect(json.out).toStrictEqual([]);
    expect(lines(json.err)).toStrictEqual([
      { kind: "note", text: "step one" },
      { kind: "note", text: "step two" },
      { kind: "note", text: "still two" },
      { kind: "error", error: "Stalled", exit: 6, fields: { step: 2 }, written: [] },
    ]);
    const text = await call(programOf([stepping(true)]), { argv: ["steps"] });
    expect(text.code).toBe(6);
    expect(text.err.at(-1)).toBe("stalled at step 2\n");
  });
});

// Gain carried for upstream (a command without JSON): a command that declares no output contract
// and opts out of the runner's two options.
describe("a jsonless command", () => {
  const plain = defineCommand({
    name: "say",
    summary: "say a line",
    input: {},
    jsonless: true,
    exits: {},
    run: ({ say }: RunContext<Inputs>): Effect.Effect<void> => say("said"),
  });

  test("runs and writes its lines as text", async () => {
    const result = await call(programOf([plain]), { argv: ["say"] });
    expect(result.code).toBe(0);
    expect(result.out).toStrictEqual(["said\n"]);
    expect(result.err).toStrictEqual([]);
  });

  test.each(["--json", "--json-schema"])(
    "refuses %s as an option it does not declare, writing nothing on stdout",
    async (option) => {
      const result = await call(programOf([plain]), { argv: ["say", option] });
      expect(result.code).toBe(2);
      expect(result.out).toStrictEqual([]);
      expect(result.err).toStrictEqual([`error: unknown option '${option}'\n`]);
    },
  );

  test("lists neither option in its help, while another command keeps both", async () => {
    const todos = makeTodos();
    const program = programOf([plain, ...todos.program.commands]);
    const help = await call(program, { argv: ["say", "--help"] });
    expect(help.out.join("")).not.toContain("--json");
    const other = await call(program, { argv: [...rename, "--json"], env });
    expect(other.code).toBe(0);
    expect(other.out.join("")).toBe(`${JSON.stringify({ id: "t1", name: "one" }, null, 2)}\n`);
  });
});
