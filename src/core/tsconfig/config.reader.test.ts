// What every tsconfig command reads first, on plain inputs: the refusals in their order, each
// asking nothing after it; the pipe guard; and the running TypeScript, from the flag or the
// installed package.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import type { Stdin } from "../baseline/index.js";
import { readConfig } from "./config.reader.js";
import type { ConfigInputs, InstalledTypescript, NamedConfig } from "./config.reader.js";

/** What the inputs were asked, in order. */
type Asked = "stdin" | "namedConfig" | "installedTypescript";

/** A project as the inputs answer it. */
interface Project {
  readonly project?: string;
  readonly typescript?: string | null;
  readonly stdin?: Stdin;
  readonly named?: NamedConfig;
  readonly installed?: InstalledTypescript;
}

const RESOLVED = { strict: true, noEmit: true, skipLibCheck: true };

const piped = (options: Readonly<Record<string, unknown>> = RESOLVED): Stdin => ({
  kind: "text",
  text: JSON.stringify({ compilerOptions: options }),
});

const INSTALLED: InstalledTypescript = {
  kind: "version",
  version: "7.0.2",
  file: "/p/node_modules/typescript/package.json",
};

/** What `readConfig` read, what it asked, the reason it refused with (`none` when it read), its
 *  sentence (empty when it read), and the options of the set it asks (none when it refused). */
interface Ran {
  readonly read: Effect.Success<ReturnType<typeof readConfig>>;
  readonly asked: readonly Asked[];
  readonly reason: string;
  readonly message: string;
  readonly set: readonly string[];
}

/** `readConfig` run for `check` on `project`, and what it asked. */
function ask(project: Project): Pick<Ran, "read" | "asked"> {
  const asked: Asked[] = [];
  const answer = <T>(name: Asked, value: T): Effect.Effect<T> =>
    Effect.sync(() => {
      asked.push(name);
      return value;
    });
  const inputs: ConfigInputs = {
    project: project.project ?? "tsconfig.json",
    typescript: project.typescript ?? null,
    stdin: () => answer("stdin", project.stdin ?? piped()),
    namedConfig: () =>
      answer("namedConfig", project.named ?? { kind: "read", options: { noEmit: true } }),
    installedTypescript: () => answer("installedTypescript", project.installed ?? INSTALLED),
  };
  return { read: Effect.runSync(readConfig(inputs, "check")), asked };
}

/** `readConfig` run for `check` on `project`. */
function run(project: Project): Ran {
  const ran = ask(project);
  const { read } = ran;
  return read.ok
    ? { ...ran, reason: "none", message: "", set: read.set.map(({ option }) => option) }
    : { ...ran, reason: read.refusal.reason, message: read.refusal.message, set: [] };
}

const reasonOf = (project: Project): string => run(project).reason;

describe("the refusals, in order", () => {
  const BROKEN_STDIN: Stdin = { kind: "text", text: "" };
  const MISSING: NamedConfig = { kind: "missing" };
  const MISMATCH: NamedConfig = { kind: "read", options: { noUnusedLocals: true } };
  const NONE: InstalledTypescript = { kind: "none" };

  test.each([
    {
      name: "every input broken",
      project: { stdin: BROKEN_STDIN, named: MISSING, installed: NONE },
      reason: "stdin-empty",
      asked: ["stdin"],
    },
    {
      name: "a missing configuration and no TypeScript",
      project: { named: MISSING, installed: NONE },
      reason: "config-missing",
      asked: ["stdin", "namedConfig"],
    },
    {
      name: "an unreadable configuration",
      project: { named: { kind: "unreadable", message: "m" } as const },
      reason: "config-unreadable",
      asked: ["stdin", "namedConfig"],
    },
    {
      name: "a pipe of another file and no TypeScript",
      project: { named: MISMATCH, installed: NONE },
      reason: "pipe-mismatch",
      asked: ["stdin", "namedConfig"],
    },
    {
      name: "no TypeScript",
      project: { installed: NONE },
      reason: "typescript-unknown",
      asked: ["stdin", "namedConfig", "installedTypescript"],
    },
    {
      name: "nothing broken",
      project: {},
      reason: "none",
      asked: ["stdin", "namedConfig", "installedTypescript"],
    },
  ])("$name: $reason, after asking $asked", ({ project, reason, asked }) => {
    const ran = run(project);
    expect(ran.reason).toBe(reason);
    expect(ran.asked).toStrictEqual(asked);
  });
});

describe("the pipe guard", () => {
  test("names the option, both values and the file to pipe", () => {
    const { read } = run({
      project: "tsconfig.test.json",
      stdin: piped({ strict: true }),
      named: { kind: "read", options: { noUnusedLocals: true, rootDir: "." } },
    });
    expect(read).toStrictEqual({
      ok: false,
      refusal: {
        reason: "pipe-mismatch",
        message:
          "tsconfig.test.json sets noUnusedLocals: true; the piped configuration has noUnusedLocals: false. Pipe `tsc --showConfig -p tsconfig.test.json`.",
      },
    });
  });

  test.each([
    { option: "declaration", value: true },
    { option: "composite", value: true },
    { option: "strict", value: false },
  ])("refuses a pipe that holds $option otherwise than the file", ({ option, value }) => {
    const named: NamedConfig = { kind: "read", options: { [option]: value } };
    expect(reasonOf({ stdin: piped({ strict: true }), named })).toBe("pipe-mismatch");
  });

  test("never compares an option holdline does not judge, which tsc may not print", () => {
    const named: NamedConfig = {
      kind: "read",
      options: { noErrorTruncation: true, pretty: false, preserveConstEnums: false, noEmit: true },
    };
    expect(reasonOf({ stdin: piped({ strict: true, preserveConstEnums: true }), named })).toBe(
      "none",
    );
  });

  test("reads an option tsc does not print by its effective value", () => {
    const named: NamedConfig = { kind: "read", options: { strictNullChecks: true, strict: true } };
    expect(reasonOf({ stdin: piped({ strict: true }), named })).toBe("none");
    expect(reasonOf({ stdin: piped({ strict: false }), named })).toBe("pipe-mismatch");
  });

  test("ignores the options the named file sets to anything but a boolean", () => {
    const named: NamedConfig = { kind: "read", options: { target: "es2022", lib: ["es2023"] } };
    expect(reasonOf({ named })).toBe("none");
  });
});

describe("the running TypeScript", () => {
  test("is --typescript's when given, the installed package never asked", () => {
    const ran = run({ typescript: "5.7.3", installed: { kind: "none" } });
    expect(ran.read).toMatchObject({ ok: true, running: { version: "5.7.3", newestSet: null } });
    expect(ran.asked).not.toContain("installedTypescript");
  });

  test("is the installed package's otherwise", () => {
    expect(run({}).read).toMatchObject({ ok: true, running: { version: "7.0.2" } });
  });

  test("names the newest set for a newer release", () => {
    expect(run({ typescript: "9.0.0" }).read).toMatchObject({
      ok: true,
      running: { version: "9.0.0", newestSet: "7.0" },
    });
  });

  test("names --typescript when none is installed", () => {
    expect(run({ installed: { kind: "none" } }).message).toContain("`--typescript <version>`");
  });

  test.each([
    {
      name: "a package.json that cannot be read",
      installed: {
        kind: "unreadable",
        file: "/p/package.json",
        message: "Unexpected token",
      } as const,
    },
    {
      name: "a version that is not X.Y.Z",
      installed: { kind: "version", version: "next", file: "/p/package.json" } as const,
    },
  ])("refuses $name as typescript-unreadable, naming the file", ({ installed }) => {
    const ran = run({ installed });
    expect(ran.reason).toBe("typescript-unreadable");
    expect(ran.message).toContain("/p/package.json");
  });

  test("gives the set for whether declarations are emitted", () => {
    const options = (declaration: boolean): Stdin => piped({ ...RESOLVED, declaration });
    expect(run({ stdin: options(true) }).set).toContain("isolatedDeclarations");
    expect(run({ stdin: options(false) }).set).not.toContain("isolatedDeclarations");
  });
});
