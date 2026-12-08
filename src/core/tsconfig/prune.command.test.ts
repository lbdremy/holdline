// The `prune` use case, on plain inputs: what it keeps of the base's baseline, what it drops of the
// checked configuration, what HEAD caps, the order of its refusals, and the one file it writes.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import type { BaselineAtBase, Stdin } from "../baseline/index.js";
import { prune } from "./index.js";
import type { Decision, PruneInputs } from "./index.js";

type Entry = Parameters<typeof holdline.write<"tsconfig-baseline">>[1]["entries"][number];

/** What the inputs were asked, in order. */
type Asked = "stdin" | "namedConfig" | "installedTypescript" | "baselineAtBase" | "baselineAtHead";

const entry = (option: string, reason = "debt", config = "tsconfig.json"): Entry => ({
  config,
  option,
  reason,
});

const baselineOf = (configs: readonly string[], entries: readonly Entry[] = []): string =>
  holdline.write("tsconfig-baseline", { configs, entries });

const COMMIT = "0123456789abcdef0123456789abcdef01234567";

const text = (body: string): BaselineAtBase => ({ kind: "text", commit: COMMIT, text: body });

/** A project as the inputs answer it. */
interface Project {
  readonly resolved: Readonly<Record<string, boolean>>;
  readonly project?: string;
  readonly base?: string;
  readonly stdin?: Stdin;
  readonly atBase: BaselineAtBase;
  readonly atHead?: BaselineAtBase;
}

/** `prune` run on `project`, and what it asked. */
function run(project: Project): Decision & { readonly asked: readonly Asked[] } {
  const asked: Asked[] = [];
  const answer = <T>(name: Asked, value: T): Effect.Effect<T> =>
    Effect.sync(() => {
      asked.push(name);
      return value;
    });
  const piped: Stdin = {
    kind: "text",
    text: JSON.stringify({ compilerOptions: project.resolved }),
  };
  const inputs: PruneInputs = {
    project: project.project ?? "tsconfig.json",
    typescript: "7.0.2",
    base: project.base ?? "HEAD",
    stdin: () => answer("stdin", project.stdin ?? piped),
    namedConfig: () => answer("namedConfig", { kind: "read", options: project.resolved }),
    installedTypescript: () =>
      answer("installedTypescript", { kind: "version", version: "7.0.2", file: "package.json" }),
    baselineAtBase: () => answer("baselineAtBase", project.atBase),
    baselineAtHead: () => answer("baselineAtHead", project.atHead ?? project.atBase),
  };
  return { ...Effect.runSync(prune(inputs)), asked };
}

/** The baseline a decision writes, read; a decision that writes none fails the test. */
function written(decision: Decision): {
  readonly configs: readonly string[];
  readonly entries: readonly Entry[];
} {
  const file = decision.writes.find(({ file: name }) => name === "tsconfig-baseline.json");
  const read = holdline.parse["tsconfig-baseline"](file?.text ?? "");
  if (!read.ok) {
    throw new Error("no baseline was written");
  }
  return read.value;
}

const refusalIn = ({ answer }: Decision): { readonly reason: string; readonly message: string } =>
  answer.refused ?? { reason: "none", message: "" };

/** `strict: true`, `skipLibCheck` back to false, `noUnusedLocals` still off. */
const RESOLVED = { strict: true, skipLibCheck: false, noUnusedLocals: false };

const TWO = baselineOf(
  ["tsconfig.json", "tsconfig.test.json"],
  [
    entry("skipLibCheck", "A dependency's types fail."),
    entry("noUnusedLocals", "Tests declare locals."),
    entry("skipLibCheck", "Tests too.", "tsconfig.test.json"),
  ],
);

describe("prune lowers the checked configuration, keeping the rest as the base has it", () => {
  test("drops the entries no longer needed, keeps the others with their reasons, adds none", () => {
    const ran = run({ resolved: RESOLVED, atBase: text(TWO) });
    expect(written(ran)).toStrictEqual({
      configs: ["tsconfig.json", "tsconfig.test.json"],
      entries: [
        entry("noUnusedLocals", "Tests declare locals."),
        entry("skipLibCheck", "Tests too.", "tsconfig.test.json"),
      ],
    });
    expect(ran.answer).toMatchObject({
      tool: "tsconfig",
      command: "prune",
      ok: true,
      config: "tsconfig.json",
      baseline: { entries: 2, debt: 0 },
      pruned: {
        base: "HEAD",
        dropped: [{ option: "skipLibCheck", reason: "A dependency's types fail." }],
      },
      looser: [],
      stale: [],
      unreasoned: [],
    });
    expect(ran.writes.map(({ file }) => file)).toStrictEqual(["tsconfig-baseline.json"]);
  });

  test("an option nothing asks for is dropped too, and a configuration at the strictest is kept listed", () => {
    const ran = run({
      resolved: { strict: true },
      atBase: text(baselineOf(["tsconfig.json"], [entry("notAnOption", "x")])),
    });
    expect(written(ran)).toStrictEqual({ configs: ["tsconfig.json"], entries: [] });
    expect(ran.answer.pruned?.dropped).toStrictEqual([{ option: "notAnOption", reason: "x" }]);
  });

  test("keeps only the entries and configurations HEAD also holds, with the base's reasons", () => {
    const atHead = baselineOf(
      ["tsconfig.json"],
      [entry("skipLibCheck", "Changed at HEAD."), entry("noUnusedLocals", "Changed at HEAD.")],
    );
    const ran = run({
      resolved: RESOLVED,
      base: "main",
      atBase: text(TWO),
      atHead: text(atHead),
    });
    expect(written(ran)).toStrictEqual({
      configs: ["tsconfig.json"],
      entries: [entry("noUnusedLocals", "Tests declare locals.")],
    });
    expect(ran.answer.pruned?.base).toBe("main");
  });

  test("an entry only HEAD has is never written", () => {
    const ran = run({
      resolved: { strict: true, noUnusedLocals: false },
      atBase: text(baselineOf(["tsconfig.json"])),
      atHead: text(baselineOf(["tsconfig.json"], [entry("noUnusedLocals")])),
    });
    expect(written(ran).entries).toStrictEqual([]);
    expect(ran.answer.pruned?.dropped).toStrictEqual([]);
  });
});

describe("prune refuses, writing nothing, in order", () => {
  test("an empty stdin, before anything else is asked", () => {
    const ran = run({
      resolved: {},
      stdin: { kind: "text", text: "" },
      atBase: text(TWO),
    });
    expect(refusalIn(ran).reason).toBe("stdin-empty");
    expect(ran.asked).toStrictEqual(["stdin"]);
    expect(ran.writes).toStrictEqual([]);
    expect(ran.answer.ok).toBe(false);
  });

  test("a base that names no commit", () => {
    const ran = run({ resolved: RESOLVED, base: "nope", atBase: { kind: "unresolved" } });
    expect(refusalIn(ran).reason).toBe("base-unresolved");
    expect(refusalIn(ran).message).toContain("`nope`");
    expect(ran.asked).not.toContain("baselineAtHead");
    expect(ran.writes).toStrictEqual([]);
  });

  test("a base without a baseline, naming init", () => {
    const ran = run({ resolved: RESOLVED, atBase: { kind: "missing", commit: COMMIT } });
    expect(refusalIn(ran).reason).toBe("no-baseline");
    expect(refusalIn(ran).message).toContain("holdline tsconfig init");
    expect(ran.writes).toStrictEqual([]);
  });

  test("a HEAD without a baseline, the base holding one", () => {
    const ran = run({
      resolved: RESOLVED,
      base: "main",
      atBase: text(TWO),
      atHead: { kind: "missing", commit: COMMIT },
    });
    expect(refusalIn(ran).reason).toBe("no-baseline");
    expect(refusalIn(ran).message).toContain("`HEAD`");
    expect(ran.writes).toStrictEqual([]);
  });

  test.each([
    { name: "unreadable", body: "{oops", reason: "baseline-unreadable" },
    {
      name: "repeated",
      body: baselineOf(["tsconfig.json"], [entry("skipLibCheck"), entry("skipLibCheck", "x")]),
      reason: "duplicate-entries",
    },
  ])("a base baseline that is $name: $reason, named `at <base>`", ({ body, reason }) => {
    const ran = run({ resolved: RESOLVED, base: "main", atBase: text(body) });
    expect(refusalIn(ran).reason).toBe(reason);
    expect(refusalIn(ran).message).toContain("tsconfig-baseline.json at `main`");
    expect(ran.writes).toStrictEqual([]);
  });

  test("a HEAD baseline that cannot be read, named at HEAD", () => {
    const ran = run({ resolved: RESOLVED, atBase: text(TWO), atHead: text("{oops") });
    expect(refusalIn(ran).reason).toBe("baseline-unreadable");
    expect(refusalIn(ran).message).toContain("tsconfig-baseline.json at `HEAD`");
  });

  test.each([
    { name: "the base", atBase: baselineOf(["tsconfig.test.json"]), atHead: TWO, at: "main" },
    { name: "HEAD", atBase: TWO, atHead: baselineOf(["tsconfig.test.json"]), at: "HEAD" },
  ])("a configuration $name does not list, naming init", ({ atBase, atHead, at }) => {
    const ran = run({
      resolved: RESOLVED,
      base: "main",
      atBase: text(atBase),
      atHead: text(atHead),
    });
    expect(refusalIn(ran).reason).toBe("not-listed");
    expect(refusalIn(ran).message).toContain(`at \`${at}\``);
    expect(refusalIn(ran).message).toContain("holdline tsconfig init");
    expect(ran.writes).toStrictEqual([]);
  });
});
