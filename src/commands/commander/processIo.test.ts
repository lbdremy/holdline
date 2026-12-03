// processIo against a fake process object: its stdin is an in-memory stream, never the real one,
// and its files live in a temporary folder.
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { Effect } from "effect";
import { describe, expect, test, vi } from "vitest";
import { processIo, runner } from "./index.js";
import { defineProgram } from "../contract/index.js";
import { listTodos, renameTodo } from "../testing/renameTodo.js";
import { withoutServices } from "./testing/memoryIo.js";

const program = defineProgram({
  name: "todos",
  version: "1.0.0",
  exits: { refused: 2, defect: 70 },
  commands: [renameTodo, listTodos],
});

interface FakeOptions {
  readonly argv?: ReadonlyArray<string>;
  readonly env?: Record<string, string | undefined>;
  readonly isTTY?: boolean;
  readonly columns?: number;
  readonly stdinIsTTY?: boolean;
}

/** The members of the process `processIo` reads, which the fake carries. */
interface FakeProcess {
  readonly argv: string[];
  readonly env: Record<string, string | undefined>;
  readonly stdout: { readonly isTTY: boolean; readonly columns: number | undefined };
  readonly stderr: object;
  readonly stdin: Readable;
}

/** The fake, as the process `processIo` is handed: every member it reads is the fake's. */
function asProcess(fake: FakeProcess): NodeJS.Process;
function asProcess(fake: FakeProcess): unknown {
  return fake;
}

function fakeProcess(options: FakeOptions = {}) {
  const reads = { count: 0 };
  const stdout = {
    isTTY: options.isTTY ?? false,
    columns: options.columns,
    write: vi.fn<(text: string) => boolean>(),
  };
  const stderr = { write: vi.fn<(text: string) => boolean>() };
  const stdin = Object.assign(
    Readable.from(
      (function* () {
        reads.count += 1;
        yield "hello ";
        yield "stdin";
      })(),
    ),
    options.stdinIsTTY === undefined ? {} : { isTTY: options.stdinIsTTY },
  );
  const process = asProcess({
    argv: ["node", "todos.js", ...(options.argv ?? ["rename-todo", "t1"])],
    env: options.env ?? { PATH: "/bin" },
    stdout,
    stderr,
    stdin,
  });
  return { process, stdout, stderr, reads };
}

describe("processIo", () => {
  test("answers the arguments after the script and the whole environment", () => {
    const io = processIo(fakeProcess().process);
    expect(io.argv).toStrictEqual(["rename-todo", "t1"]);
    expect(io.env).toStrictEqual({ PATH: "/bin" });
  });

  test("reads nothing from stdin for a command that declares none", async () => {
    const fake = fakeProcess({ argv: ["--version"] });
    const code = await Effect.runPromise(
      withoutServices(runner.run(program, processIo(fake.process))),
    );
    expect(code).toBe(0);
    expect(fake.reads.count).toBe(0);
    expect(fake.stdout.write).toHaveBeenCalled();
  });

  test("reads stdin once across two evaluations, and answers the same text", async () => {
    const fake = fakeProcess();
    const io = processIo(fake.process);
    expect(fake.reads.count).toBe(0);
    const first = await Effect.runPromise(io.stdin);
    const second = await Effect.runPromise(io.stdin);
    expect(first).toBe("hello stdin");
    expect(second).toBe(first);
    expect(fake.reads.count).toBe(1);
  });

  test("writes out to stdout and err to stderr", async () => {
    const fake = fakeProcess();
    const io = processIo(fake.process);
    await Effect.runPromise(io.out("a"));
    await Effect.runPromise(io.err("b"));
    expect(fake.stdout.write).toHaveBeenCalledExactlyOnceWith("a");
    expect(fake.stderr.write).toHaveBeenCalledExactlyOnceWith("b");
  });

  test("reports 80 columns and no colour without a terminal", () => {
    const io = processIo(fakeProcess({ columns: 120 }).process);
    expect(io.terminal).toStrictEqual({ columns: 80, color: false });
  });

  test("takes the width and the colour from a terminal", () => {
    const io = processIo(fakeProcess({ isTTY: true, columns: 120 }).process);
    expect(io.terminal).toStrictEqual({ columns: 120, color: true });
  });

  test("falls back to 80 columns on a terminal that reports no width", () => {
    const io = processIo(fakeProcess({ isTTY: true }).process);
    expect(io.terminal).toStrictEqual({ columns: 80, color: true });
  });

  test("turns colour off when NO_COLOR is set", () => {
    const io = processIo(fakeProcess({ isTTY: true, env: { NO_COLOR: "" } }).process);
    expect(io.terminal.color).toBe(false);
  });

  test("reports whether stdin is a terminal, and reads none to say so", () => {
    expect(processIo(fakeProcess().process).stdinIsTerminal).toBe(false);
    const fake = fakeProcess({ stdinIsTTY: true });
    expect(processIo(fake.process).stdinIsTerminal).toBe(true);
    expect(fake.reads.count).toBe(0);
  });
});

async function inTemporaryFolder(body: (folder: string) => Promise<void>): Promise<void> {
  const folder = await mkdtemp(join(tmpdir(), "cli-command-"));
  try {
    await body(folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

describe("processIo's files", () => {
  test("reads a file's bytes", async () => {
    await inTemporaryFolder(async (folder) => {
      const path = join(folder, "in.json");
      await writeFile(path, '{"a":1}');
      const io = processIo(fakeProcess().process);
      const bytes = await Effect.runPromise(io.readFile(path));
      expect(new TextDecoder().decode(bytes)).toBe('{"a":1}');
    });
  });

  test("fails with why a file cannot be read", async () => {
    await inTemporaryFolder(async (folder) => {
      const io = processIo(fakeProcess().process);
      const why = await Effect.runPromise(Effect.flip(io.readFile(join(folder, "missing.json"))));
      expect(why).toBe("no such file or directory");
    });
  });

  test("writes a file, creating the folders above it", async () => {
    await inTemporaryFolder(async (folder) => {
      const path = join(folder, "out", "deep", "a.md");
      const io = processIo(fakeProcess().process);
      await Effect.runPromise(io.writeFile(path, new TextEncoder().encode("# a\n")));
      expect(await readFile(path, "utf8")).toBe("# a\n");
    });
  });

  test("fails with why a file cannot be written", async () => {
    await inTemporaryFolder(async (folder) => {
      const io = processIo(fakeProcess().process);
      const why = await Effect.runPromise(Effect.flip(io.writeFile(folder, new Uint8Array())));
      expect(why.length).toBeGreaterThan(0);
    });
  });
});
