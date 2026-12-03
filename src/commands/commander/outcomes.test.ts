import { Data, Effect } from "effect";
import * as Schema from "effect/Schema";
import { describe, expect, test, vi } from "vitest";
import { defineCommand, defineProgram, reject, strip } from "../contract/index.js";
import { TodoArchived, TodoNotFound, TodoView } from "../testing/renameTodo.js";
import { call } from "./testing/memoryIo.js";
import { makeTodos, programOf, type RenameRun, type RenameValue } from "./testing/todos.js";

const env = { TODOS_DB: "db" };
const terminal = { columns: 40, color: false };
const rename = ["rename-todo", "t1", "--to", "one"];

/** A value with a key the contract does not declare, past the types. */
const withExtra: RenameRun = () => {
  const todo = { id: "t1", name: "one", archived: false };
  return Effect.succeed(todo);
};

/** A run that fails with `error`, which the types of `rename-todo` forbid: a failure only a bug
 *  makes. */
function failingPastTypes(error: unknown): RenameRun;
function failingPastTypes(error: unknown): unknown {
  return () => Effect.fail(error);
}

describe("the output, reduced before render", () => {
  test("strip drops the excess and render receives the terminal", async () => {
    const render = vi.fn<(todo: RenameValue) => string>((todo) => `${todo.id} ${todo.name}`);
    const todos = makeTodos({
      run: withExtra,
      render,
      output: strip(TodoView),
    });
    const result = await call(todos.program, {
      argv: rename,
      env,
      ...terminal,
    });
    expect(render).toHaveBeenCalledWith({ id: "t1", name: "one" }, terminal);
    expect(result.out).toStrictEqual(["t1 one\n"]);
    expect(result.code).toBe(0);
  });

  test("reject makes an excess key a defect, with out empty", async () => {
    const render = vi.fn<(todo: RenameValue) => string>((todo) => todo.id);
    const todos = makeTodos({
      run: withExtra,
      render,
      output: reject(TodoView),
    });
    const result = await call(todos.program, {
      argv: rename,
      env,
      ...terminal,
    });
    expect(render).not.toHaveBeenCalled();
    expect(result.out).toStrictEqual([]);
    expect(result.err.join("")).toContain("defect:");
    expect(result.code).toBe(70);
  });

  test("without an output contract, render receives the value itself", async () => {
    const names = ["a", "b"];
    const listRender = vi.fn<(value: ReadonlyArray<string>) => string>((value) => value.join(","));
    const todos = makeTodos({ listRender });
    todos.listRun.mockReturnValue(Effect.succeed(names));
    const result = await call(todos.program, { argv: ["list-todos"] });
    expect(listRender.mock.calls[0]?.[0]).toBe(names);
    expect(result.out).toStrictEqual(["a,b\n"]);
  });
});

class Gone extends Data.TaggedError("Gone")<object> {}
class EmptyName extends Data.TaggedError("EmptyName")<object> {}
class Big extends Data.TaggedError("Big")<{
  readonly n: bigint;
  readonly loop?: unknown;
}> {}

const failing =
  (effect: Effect.Effect<RenameValue>): RenameRun =>
  () =>
    effect;

describe("errors to their codes, defects to the defect code", () => {
  test("a declared error ends with its code, its tag and fields on err", async () => {
    const todos = makeTodos({
      run: () => Effect.fail(new TodoNotFound({ id: "t9" })),
    });
    const result = await call(todos.program, { argv: rename, env });
    expect(result.err).toStrictEqual(['TodoNotFound {"id":"t9"}\n']);
    expect(result.out).toStrictEqual([]);
    expect(result.code).toBe(3);
  });

  const defects: ReadonlyArray<readonly [string, RenameRun, (value: RenameValue) => string]> = [
    ["an unmapped tag", failingPastTypes(new Gone()), (t) => t.id],
    ["an untagged failure", failingPastTypes("boom"), (t) => t.id],
    ["a die", failing(Effect.die(new Error("died"))), (t) => t.id],
    [
      "a throwing render",
      () => Effect.succeed({ id: "t1", name: "one" }),
      () => {
        throw new Error("render broke");
      },
    ],
  ];
  test.each(defects)("%s is a defect", async (_name, run, render) => {
    const todos = makeTodos({ run, render });
    const result = await call(todos.program, { argv: rename, env });
    expect(result.out).toStrictEqual([]);
    expect(result.err.join("")).toMatch(/^defect: /);
    expect(result.code).toBe(70);
  });

  test("a mapped error with a bigint field ends with its code", async () => {
    const command = defineCommand({
      name: "big",
      summary: "fails with a bigint",
      input: {},
      exits: { Big: 5 },
      run: () => Effect.fail(new Big({ n: 1n })),
      render: () => "",
    });
    const result = await call(programOf([command]), { argv: ["big"] });
    expect(result.err).toStrictEqual(['Big {"n":1n}\n']);
    expect(result.out).toStrictEqual([]);
    expect(result.code).toBe(5);
  });

  test("a mapped error with a field JSON cannot encode ends with its code", async () => {
    const loop: { self?: unknown } = {};
    loop.self = loop;
    const command = defineCommand({
      name: "loop",
      summary: "fails with a circular field",
      input: {},
      exits: { Big: 6 },
      run: () => Effect.fail(new Big({ n: 2n, loop })),
      render: () => "",
    });
    const result = await call(programOf([command]), { argv: ["loop"] });
    expect(result.err.join("")).toMatch(/^Big /);
    expect(result.code).toBe(6);
  });

  test("a mapped EmptyName ends with its code", async () => {
    const command = defineCommand({
      name: "make",
      summary: "make one",
      input: {},
      exits: { EmptyName: 2 },
      run: () => Effect.fail(new EmptyName()),
      render: () => "",
    });
    const result = await call(programOf([command]), { argv: ["make"] });
    expect(result.err.join("")).toContain("EmptyName");
    expect(result.code).toBe(2);
  });

  test("a mapped tag may answer the program's refused code", async () => {
    const todos = makeTodos({
      run: () => Effect.fail(new TodoArchived({ id: "t1" })),
      exits: { TodoNotFound: 3, TodoArchived: 2 },
    });
    const result = await call(todos.program, { argv: rename, env });
    expect(result.code).toBe(2);
  });
});

describe("a command may not answer with the defect code", () => {
  test.each([["list-todos"], rename])("%s runs nothing, ends 70", async (...argv) => {
    const todos = makeTodos({ exits: { TodoNotFound: 3, TodoArchived: 70 } });
    const result = await call(todos.program, { argv: argv.flat(), env });
    expect(todos.runs()).toBe(0);
    expect(result.out).toStrictEqual([]);
    const err = result.err.join("");
    expect(err).toContain("rename-todo");
    expect(err).toContain("70");
    expect(result.code).toBe(70);
  });
});

describe("the calls that reach rename-todo's run", () => {
  test("renders t1 one and ends 0", async () => {
    const todos = makeTodos();
    const result = await call(todos.program, { argv: rename, env });
    expect(result.out).toStrictEqual(["t1 one\n"]);
    expect(result.code).toBe(0);
  });

  test("hands run dryRun: true", async () => {
    const todos = makeTodos();
    await call(todos.program, { argv: [...rename, "--dry-run"], env });
    expect(todos.run.mock.calls[0]?.[0].flags).toStrictEqual({
      to: "one",
      dryRun: true,
    });
  });

  test("maps TodoNotFound to 3", async () => {
    const todos = makeTodos({
      run: () => Effect.fail(new TodoNotFound({ id: "t9" })),
    });
    const result = await call(todos.program, {
      argv: ["rename-todo", "t9", "--to", "x"],
      env,
    });
    expect(result.err.join("")).toContain("TodoNotFound");
    expect(result.code).toBe(3);
  });
});

// Gain carried for upstream (verdict codes): codes a successful output answers with.
describe("a verdict code", () => {
  const Report = Schema.Struct({ errors: Schema.Number, warnings: Schema.Number });
  function lint(verdicts: Readonly<Record<number, (report: typeof Report.Type) => boolean>>) {
    return defineCommand({
      name: "lint",
      summary: "lint",
      input: { args: reject(Schema.Tuple([Schema.NumberFromString, Schema.NumberFromString])) },
      output: strip(Report),
      exits: {},
      verdicts,
      run: ({ input }) => Effect.succeed({ errors: input.args[0], warnings: input.args[1] }),
      render: (report) => `${report.errors} errors, ${report.warnings} warnings`,
    });
  }
  const graded = lint({ 5: (report) => report.warnings > 0, 1: (report) => report.errors > 0 });

  test("is the first whose predicate holds, in ascending order, after the output is written", async () => {
    const both = await call(programOf([graded]), { argv: ["lint", "2", "3"] });
    expect(both.code).toBe(1);
    expect(both.out).toStrictEqual(["2 errors, 3 warnings\n"]);
    const warned = await call(programOf([graded]), { argv: ["lint", "0", "3"] });
    expect(warned.code).toBe(5);
    const clean = await call(programOf([graded]), { argv: ["lint", "0", "0"] });
    expect(clean.code).toBe(0);
  });

  test("is a defect, with out empty, when its predicate throws", async () => {
    const broken = lint({
      1: () => {
        throw new Error("predicate broke");
      },
    });
    const result = await call(programOf([broken]), { argv: ["lint", "1", "0"] });
    expect(result.code).toBe(70);
    expect(result.out).toStrictEqual([]);
    expect(result.err.join("")).toMatch(/^defect: /);
  });

  test.each([
    [0, "the code of a success with no verdict"],
    [2, "the program's refused code"],
    [70, "the program's defect code"],
  ])("stops the program when it is %i, naming the command and why", async (code, why) => {
    const run = vi.fn<() => Effect.Effect<ReadonlyArray<string>>>(() => Effect.succeed(["a"]));
    const ok = defineCommand({
      name: "ok",
      summary: "ok",
      input: {},
      output: strip(Schema.Array(Schema.String)),
      exits: {},
      run,
    });
    const result = await call(programOf([ok, lint({ [code]: () => true })]), { argv: ["ok"] });
    expect(result.code).toBe(70);
    expect(result.out).toStrictEqual([]);
    expect(result.err).toStrictEqual([`error: lint answers ${code} as a verdict, ${why}\n`]);
    expect(run).not.toHaveBeenCalled();
  });
});

// Gain carried for upstream (a declared error's text form): a sentence for a person.
const sentenced = (say: (error: TodoNotFound) => string) =>
  defineCommand({
    name: "find",
    summary: "find",
    input: {},
    exits: { TodoNotFound: 3, TodoArchived: 4 },
    run: () => Effect.fail<TodoNotFound | TodoArchived>(new TodoNotFound({ id: "t9" })),
    texts: { TodoNotFound: say },
  });

describe("a declared error's text", () => {
  test("is written in place of the runner's own, with its code", async () => {
    const result = await call(programOf([sentenced((error) => `no todo ${error.id}`)]), {
      argv: ["find"],
    });
    expect(result.code).toBe(3);
    expect(result.out).toStrictEqual([]);
    expect(result.err).toStrictEqual(["no todo t9\n"]);
  });

  test("leaves a tag without a text to the runner's own form", async () => {
    const archived = defineCommand({
      name: "find",
      summary: "find",
      input: {},
      exits: { TodoNotFound: 3, TodoArchived: 4 },
      run: () => Effect.fail<TodoNotFound | TodoArchived>(new TodoArchived({ id: "t1" })),
      texts: { TodoNotFound: (error) => `no todo ${error.id}` },
    });
    const result = await call(programOf([archived]), { argv: ["find"] });
    expect(result.code).toBe(4);
    expect(result.err).toStrictEqual(['TodoArchived {"id":"t1"}\n']);
  });

  test("is a defect when it throws", async () => {
    const result = await call(
      programOf([
        sentenced(() => {
          throw new Error("text broke");
        }),
      ]),
      { argv: ["find"] },
    );
    expect(result.code).toBe(70);
    expect(result.err.join("")).toMatch(/^defect: /);
  });
});

// Gain carried for upstream (options for every command): the program owns its options' names.
describe("a command declaring a program option", () => {
  test("stops the program, naming the command and the option", async () => {
    const run = vi.fn<() => Effect.Effect<string>>(() => Effect.succeed("x"));
    const loud = defineCommand({
      name: "loud",
      summary: "loud",
      input: {
        flags: reject(Schema.Struct({ verbose: Schema.optionalKey(Schema.Boolean) })),
      },
      output: strip(Schema.String),
      exits: {},
      run,
    });
    const program = defineProgram({
      name: "todos",
      version: "1.0.0",
      exits: { refused: 2, defect: 70 },
      options: reject(Schema.Struct({ verbose: Schema.optionalKey(Schema.Boolean) })),
      commands: [loud],
    });
    const result = await call(program, { argv: ["loud"] });
    expect(result.code).toBe(70);
    expect(result.err).toStrictEqual([
      "error: loud declares --verbose, which the program declares for every command\n",
    ]);
    expect(run).not.toHaveBeenCalled();
  });

  test("stops a program whose own options include one the runner reserves", async () => {
    const program = defineProgram({
      name: "todos",
      version: "1.0.0",
      exits: { refused: 2, defect: 70 },
      options: reject(Schema.Struct({ json: Schema.optionalKey(Schema.Boolean) })),
      commands: [],
    });
    const result = await call(program, { argv: ["--help"] });
    expect(result.code).toBe(70);
    expect(result.err).toStrictEqual([
      "error: the program declares --json, which the runner reserves\n",
    ]);
  });
});
