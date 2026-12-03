import { Data, Effect, Exit } from "effect";
import { afterEach, describe, expect, test, vi } from "vitest";
import { runner } from "./index.js";
import type { ExitCode } from "../contract/index.js";
import { TodoNotFound } from "../testing/renameTodo.js";
import { memoryIo } from "./testing/memoryIo.js";
import { makeTodos, type RenameRun } from "./testing/todos.js";

class Gone extends Data.TaggedError("Gone")<object> {}

const env = { TODOS_DB: "db" };
const rename = ["rename-todo", "t1", "--to", "one"];

/** A run that fails or dies with what the types of `rename-todo`'s run forbid: a defect only a bug
 *  makes, which these calls make on purpose. */
function failWith(effect: Effect.Effect<never, unknown>): RenameRun;
function failWith(effect: Effect.Effect<never, unknown>): unknown {
  return () => effect;
}

/** The code a run ended with, when it ended with one. */
const codeOf = (exit: Exit.Exit<ExitCode>): ExitCode | undefined =>
  Exit.isSuccess(exit) ? exit.value : undefined;

const calls: ReadonlyArray<
  readonly [string, ReadonlyArray<string>, Parameters<typeof makeTodos>[0]]
> = [
  ["a refusal", ["nope"], {}],
  ["a missing option", ["rename-todo", "t1"], {}],
  ["help", ["--help"], {}],
  ["-h", ["-h"], {}],
  ["the empty call", [], {}],
  ["version", ["--version"], {}],
  ["a success", rename, {}],
  ["a list", ["list-todos"], {}],
  ["a mapped error", rename, { run: () => Effect.fail(new TodoNotFound({ id: "t1" })) }],
  ["an unmapped tag", rename, { run: failWith(Effect.fail(new Gone())) }],
  ["an untagged failure", rename, { run: failWith(Effect.fail("boom")) }],
  ["a die", rename, { run: failWith(Effect.die(new Error("died"))) }],
  [
    "a throwing render",
    rename,
    {
      render: () => {
        throw new Error("render broke");
      },
    },
  ],
  ["a defect-code collision", rename, { exits: { TodoNotFound: 3, TodoArchived: 70 } }],
];

describe("nothing exits but the edge", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test.each(calls)("%s ends with a code, never exits", async (_n, argv, setup) => {
    const exit = vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("process.exit was called");
    });
    const todos = makeTodos(setup);
    const memory = memoryIo({ argv, env });
    const result = await Effect.runPromise(runner.run(todos.program, memory.io).pipe(Effect.exit));
    expect(Exit.isSuccess(result)).toBe(true);
    expect(codeOf(result)).toBeTypeOf("number");
    expect(exit).not.toHaveBeenCalled();
  });
});
