// The `check` use case, on plain inputs: the order of its refusals, each asking nothing after it,
// and the one answer it gives otherwise, writing nothing.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import type { Stdin } from "../baseline/index.js";
import { check } from "./index.js";
import type { CheckInputs, Decision, InstalledTypescript, NamedConfig } from "./index.js";
import { STRICTEST_SET } from "./strictest.logic.js";

type Entry = Parameters<typeof holdline.write<"tsconfig-baseline">>[1]["entries"][number];

/** What the inputs were asked, in order. */
type Asked = "stdin" | "namedConfig" | "installedTypescript" | "baselineText";

/** A project as the inputs answer it. */
interface Project {
  readonly options?: Readonly<Record<string, boolean>>;
  readonly stdin?: Stdin;
  readonly named?: NamedConfig;
  readonly typescript?: string | null;
  readonly installed?: InstalledTypescript;
  readonly baseline: string | null;
}

/** `strict: true` and every other option of the set at its strictest, emitting declarations. */
const STRICTEST: Readonly<Record<string, boolean>> = {
  strict: true,
  ...Object.fromEntries(
    STRICTEST_SET.filter(({ family }) => !family).map(({ option, strictest }) => [
      option,
      strictest,
    ]),
  ),
  declaration: true,
};

const entry = (option: string, reason = "debt", config = "tsconfig.json"): Entry => ({
  config,
  option,
  reason,
});

const baselineOf = (entries: readonly Entry[] = [], configs = ["tsconfig.json"]): string =>
  holdline.write("tsconfig-baseline", { configs, entries });

/** `check` run on `project` for tsconfig.json, and what it asked. */
function run(project: Project): Decision & { readonly asked: readonly Asked[] } {
  const asked: Asked[] = [];
  const answer = <T>(name: Asked, value: T): Effect.Effect<T> =>
    Effect.sync(() => {
      asked.push(name);
      return value;
    });
  const options = project.options ?? STRICTEST;
  const inputs: CheckInputs = {
    project: "tsconfig.json",
    typescript: project.typescript ?? null,
    stdin: () =>
      answer(
        "stdin",
        project.stdin ?? { kind: "text", text: JSON.stringify({ compilerOptions: options }) },
      ),
    namedConfig: () => answer("namedConfig", project.named ?? { kind: "read", options }),
    installedTypescript: () =>
      answer(
        "installedTypescript",
        project.installed ?? { kind: "version", version: "7.0.2", file: "package.json" },
      ),
    baselineText: () => answer("baselineText", project.baseline),
  };
  return { ...Effect.runSync(check(inputs)), asked };
}

/** The refusal of a decision, its reason `none` when it was not refused. */
const refusalIn = ({ answer }: Decision): { readonly reason: string; readonly message: string } =>
  answer.refused ?? { reason: "none", message: "" };

describe("check's verdict", () => {
  test("passes a configuration at its strictest, naming 7.0.2 and 0 exceptions, writing nothing", () => {
    expect(run({ baseline: baselineOf() })).toStrictEqual({
      answer: {
        tool: "tsconfig",
        command: "check",
        ok: true,
        config: "tsconfig.json",
        typescript: "7.0.2",
        looser: [],
        stale: [],
        unreasoned: [],
        baseline: { entries: 0, debt: 0 },
      },
      writes: [],
      asked: ["stdin", "namedConfig", "installedTypescript", "baselineText"],
    });
  });

  test("accepts a looser option with an entry and its reason: 1 exception, 0 debt", () => {
    const ran = run({
      options: { ...STRICTEST, skipLibCheck: true },
      baseline: baselineOf([entry("skipLibCheck", "A dependency's declarations do not compile.")]),
    });
    expect(ran.answer).toMatchObject({ ok: true, looser: [], baseline: { entries: 1, debt: 0 } });
  });

  test("fails an entry whose option is no longer looser", () => {
    const ran = run({ baseline: baselineOf([entry("skipLibCheck")]) });
    expect(ran.answer).toMatchObject({
      ok: false,
      stale: [{ option: "skipLibCheck", reason: "debt" }],
    });
  });

  test("fails an entry whose option TypeScript 5.7.3 is not asked", () => {
    const { erasableSyntaxOnly, ...options } = STRICTEST;
    expect(erasableSyntaxOnly).toBe(true);
    const ran = run({
      options,
      typescript: "5.7.3",
      baseline: baselineOf([entry("erasableSyntaxOnly")]),
    });
    expect(ran.answer).toMatchObject({
      ok: false,
      typescript: "5.7.3",
      looser: [],
      stale: [{ option: "erasableSyntaxOnly" }],
    });
  });

  test("fails an entry whose reason is only whitespace", () => {
    const ran = run({
      options: { ...STRICTEST, skipLibCheck: true },
      baseline: baselineOf([entry("skipLibCheck", "  ")]),
    });
    expect(ran.answer).toMatchObject({ ok: false, unreasoned: [{ option: "skipLibCheck" }] });
  });

  test("lists every failure in one answer", () => {
    const ran = run({
      options: { ...STRICTEST, skipLibCheck: true, noUnusedLocals: false },
      baseline: baselineOf([entry("skipLibCheck", " "), entry("erasableSyntaxOnly")]),
    });
    const { looser, stale, unreasoned } = ran.answer;
    expect(
      [looser, stale, unreasoned].map((list) => list.map(({ option }) => option)),
    ).toStrictEqual([["noUnusedLocals"], ["erasableSyntaxOnly"], ["skipLibCheck"]]);
  });

  test("names the newest set for TypeScript 9.0.0", () => {
    const { erasableSyntaxOnly, ...options } = STRICTEST;
    expect(erasableSyntaxOnly).toBe(true);
    expect(run({ options, typescript: "9.0.0", baseline: baselineOf() }).answer).toMatchObject({
      ok: false,
      typescript: "9.0.0",
      newestSet: "7.0",
      looser: [{ option: "erasableSyntaxOnly", value: false, strictest: true }],
    });
  });
});

describe("check's refusals, in order", () => {
  const LISTED = baselineOf();
  const UNREADABLE = "{";
  const TWICE = baselineOf([entry("skipLibCheck"), entry("skipLibCheck")]);
  const UNLISTED = baselineOf([], ["tsconfig.build.json"]);
  const NONE: InstalledTypescript = { kind: "none" };
  const ALL = ["stdin", "namedConfig", "installedTypescript", "baselineText"];

  test.each([
    {
      name: "a terminal, no TypeScript, no baseline",
      project: { stdin: { kind: "terminal" } as const, installed: NONE, baseline: null },
      reason: "stdin-terminal",
      asked: ["stdin"],
    },
    {
      name: "a missing configuration, no baseline",
      project: { named: { kind: "missing" } as const, baseline: null },
      reason: "config-missing",
      asked: ["stdin", "namedConfig"],
    },
    {
      name: "no TypeScript, no baseline",
      project: { installed: NONE, baseline: null },
      reason: "typescript-unknown",
      asked: ALL.slice(0, 3),
    },
    { name: "no baseline", project: { baseline: null }, reason: "no-baseline", asked: ALL },
    {
      name: "an unreadable baseline",
      project: { baseline: UNREADABLE },
      reason: "baseline-unreadable",
      asked: ALL,
    },
    {
      name: "a repeated entry in an unlisting baseline",
      project: { baseline: TWICE.replace('"tsconfig.json"', '"other.json"') },
      reason: "duplicate-entries",
      asked: ALL,
    },
    {
      name: "an unlisted configuration",
      project: { baseline: UNLISTED },
      reason: "not-listed",
      asked: ALL,
    },
    { name: "nothing broken", project: { baseline: LISTED }, reason: "none", asked: ALL },
  ])("$name: $reason, writing nothing", ({ project, reason, asked }) => {
    const ran = run(project);
    expect(refusalIn(ran).reason).toBe(reason);
    expect(ran.asked).toStrictEqual(asked);
    expect(ran.writes).toStrictEqual([]);
  });

  test.each([
    { name: "no baseline", baseline: null },
    { name: "an unlisted configuration", baseline: UNLISTED },
  ])("$name names the configuration and holdline tsconfig init", ({ baseline }) => {
    const { message } = refusalIn(run({ baseline }));
    expect(message).toContain("tsconfig.json");
    expect(message).toContain("`holdline tsconfig init`");
  });

  test("a refused answer names the configuration and lists nothing", () => {
    expect(run({ baseline: null }).answer).toMatchObject({
      ok: false,
      config: "tsconfig.json",
      looser: [],
      stale: [],
      unreasoned: [],
    });
  });
});
