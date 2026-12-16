// The `init` use case, on plain inputs: what it adds to the configuration and what it lists in the
// baseline for each case of the spec's §5.18 and §5.19, the files it writes and in which order, and
// the refusals that write nothing.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { heldBy } from "../../contracts/testing/heldTsconfigBaseline.js";
import { writeTsconfigBaselineV010 } from "../../contracts/testing/tsconfigBaselineV010.js";
import type { Stdin } from "../baseline/index.js";
import { init } from "./index.js";
import type { Addition } from "./effective.logic.js";
import type { Decision, InitInputs } from "./index.js";
import { STRICTEST_SET } from "./strictest.logic.js";

type Entry = Parameters<typeof writeTsconfigBaselineV010>[0]["entries"][number];
type Held = ReturnType<typeof heldBy>;

/** What the inputs were asked, in order. */
type Asked = "stdin" | "namedConfig" | "installedTypescript" | "baselineText" | "configText";

/** A project as the inputs answer it: the resolved options tsc prints, the project's name. */
interface Project {
  readonly resolved: Readonly<Record<string, boolean>>;
  readonly project?: string;
  readonly stdin?: Stdin;
  readonly typescript?: string;
  /** tsconfig-baseline.json's text (`null`: none); every other baseline file is missing. */
  readonly baseline?: string | null;
}

const FAMILY = STRICTEST_SET.filter(({ family }) => family).map(({ option }) => option);
const STRICTEST = Object.fromEntries(
  STRICTEST_SET.filter(({ family }) => !family).map(({ option, strictest }) => [option, strictest]),
);
const CONFIG_TEXT = '{ "compilerOptions": {} }';

const entry = (option: string, reason = "debt", config = "tsconfig.json"): Entry => ({
  config,
  option,
  reason,
});

const baselineOf = (configs: readonly string[], entries: readonly Entry[] = []): string =>
  writeTsconfigBaselineV010({ configs, entries });

/** `init` run on `project`, what it asked, and the edit it was given. */
function run(project: Project): Decision & {
  readonly asked: readonly Asked[];
  readonly edits: readonly (readonly [string, readonly string[]])[];
} {
  const asked: Asked[] = [];
  const edits: (readonly [string, readonly string[]])[] = [];
  const answer = <T>(name: Asked, value: T): Effect.Effect<T> =>
    Effect.sync(() => {
      asked.push(name);
      return value;
    });
  const piped: Stdin = {
    kind: "text",
    text: JSON.stringify({ compilerOptions: project.resolved }),
  };
  const baselines = new Map([["tsconfig-baseline.json", project.baseline ?? null]]);
  const inputs: InitInputs = {
    project: project.project ?? "tsconfig.json",
    typescript: project.typescript ?? null,
    stdin: () => answer("stdin", project.stdin ?? piped),
    namedConfig: () => answer("namedConfig", { kind: "read", options: project.resolved }),
    installedTypescript: () =>
      answer("installedTypescript", { kind: "version", version: "7.0.2", file: "package.json" }),
    baselineText: (file) => answer("baselineText", baselines.get(file) ?? null),
    configText: () => answer("configText", CONFIG_TEXT),
    addOptions: (text: string, additions: readonly Addition[]) => {
      edits.push([text, additions.map(({ option, value }) => `${option}: ${String(value)}`)]);
      return `${text} + ${additions.map(({ option }) => option).join(" ")}`;
    },
  };
  return { ...Effect.runSync(init(inputs)), asked, edits };
}

/** The refusal of a decision, its reason `none` when it was not refused. */
const refusalIn = ({ answer }: Decision): { readonly reason: string; readonly message: string } =>
  answer.refused ?? { reason: "none", message: "" };

/** The options a decision adds, written in its answer. */
const addedBy = ({ answer }: Decision): readonly string[] => answer.written?.added ?? [];

/** The options a decision lists as debt, written in its answer. */
const acceptedBy = ({ answer }: Decision): readonly string[] => answer.written?.accepted ?? [];

/** The options an edit was asked for, with their values (`option: value`), in the order asked. */
const askedOf = (ran: {
  readonly edits: readonly (readonly [string, readonly string[]])[];
}): readonly string[] => ran.edits.flatMap(([, additions]) => additions);

/** The baseline file `named` a decision writes, read; a decision that writes none fails the test. */
const writtenBaseline = (decision: Decision, named = "tsconfig-baseline.json"): Held =>
  heldBy(decision.writes.find(({ file }) => file === named)?.text ?? "");

/** The strictest value of `option` in the set. */
const strictestOf = (option: string): boolean | undefined =>
  STRICTEST_SET.find((row) => row.option === option)?.strictest;

/** The options of the set that are not in the `strict` family, in the set's order, but `without`. */
const nonFamily = (without: readonly string[]): readonly string[] =>
  STRICTEST_SET.filter(({ family }) => !family)
    .map(({ option }) => option)
    .filter((option) => !without.includes(option));

describe("init adds the absent looser options, in the set's order", () => {
  // TypeScript 7.0.2 turns strict, noUncheckedSideEffectImports and forceConsistentCasingInFileNames
  // on, so none of them is looser when unset.
  const DEFAULTS = ["noUncheckedSideEffectImports", "forceConsistentCasingInFileNames"];

  test("every one of TypeScript 7.0.2's, isolatedDeclarations last, each at its strictest", () => {
    const ran = run({ resolved: { strict: true, skipLibCheck: true, declaration: true } });
    const expected = nonFamily(["skipLibCheck", ...DEFAULTS]);
    expect(addedBy(ran)).toStrictEqual(expected);
    expect(addedBy(ran).at(-1)).toBe("isolatedDeclarations");
    // Each at its strictest: allowUnreachableCode and allowUnusedLabels as false, which tsc has no
    // boolean default for.
    expect(askedOf(ran)).toStrictEqual(
      expected.map((option) => `${option}: ${String(strictestOf(option))}`),
    );
    expect(acceptedBy(ran)).toStrictEqual(["skipLibCheck"]);
  });

  test("without isolatedDeclarations for a configuration that emits no declaration, and without what it already sets strictest", () => {
    const ran = run({ resolved: { strict: true, noUnusedLocals: true, erasableSyntaxOnly: true } });
    // skipLibCheck is never added: its default, false, is its strictest.
    const left = ["skipLibCheck", "isolatedDeclarations", "noUnusedLocals", "erasableSyntaxOnly"];
    expect(addedBy(ran)).toStrictEqual(nonFamily([...DEFAULTS, ...left]));
    expect(acceptedBy(ran)).toStrictEqual([]);
  });
});

describe("init and the strict family", () => {
  test("strict: true and no member by name when no strict is set (TypeScript 5.9.3)", () => {
    const ran = run({ resolved: { declaration: true }, typescript: "5.9.3" });
    expect(addedBy(ran)[0]).toBe("strict");
    expect(addedBy(ran).filter((option) => FAMILY.includes(option))).toStrictEqual([]);
    expect(askedOf(ran)[0]).toBe("strict: true");
    expect(acceptedBy(ran)).toStrictEqual([]);
  });

  test("nothing of the family under TypeScript 7.0.2, where strict defaults to true", () => {
    const added = addedBy(run({ resolved: {} }));
    expect([...FAMILY, "strict"].filter((option) => added.includes(option))).toStrictEqual([]);
  });

  test("strict: true beside a member set looser, which the baseline accepts", () => {
    const ran = run({ resolved: { strictNullChecks: false }, typescript: "5.9.3" });
    expect(addedBy(ran)[0]).toBe("strict");
    expect(acceptedBy(ran)).toStrictEqual(["strictNullChecks"]);
  });

  test("strict: false stays, no member is added, and every member the release knows is accepted", () => {
    const ran = run({ resolved: { strict: false } });
    expect(addedBy(ran)).not.toContain("strict");
    expect(acceptedBy(ran)).toStrictEqual(FAMILY);
    expect(writtenBaseline(ran).entries).toHaveLength(FAMILY.length);
    const old = acceptedBy(run({ resolved: { strict: false }, typescript: "4.0.2" }));
    expect(old).toContain("noImplicitAny");
    expect(old).not.toContain("strictBuiltinIteratorReturn");
    expect(old).not.toContain("useUnknownInCatchVariables");
  });
});

describe("init records what the configuration sets looser as debt", () => {
  test("one entry per option, each with the reason debt, ordered by option", () => {
    const ran = run({ resolved: { strict: true, skipLibCheck: true, noUnusedLocals: false } });
    expect(writtenBaseline(ran)).toStrictEqual({
      configs: ["tsconfig.json"],
      entries: [entry("noUnusedLocals"), entry("skipLibCheck")],
    });
    expect(ran.answer.written).toMatchObject({
      accepted: ["noUnusedLocals", "skipLibCheck"],
      entries: 2,
      debt: 2,
    });
  });

  test("a configuration at its strictest is listed with no entry, adds nothing, and never reads its text", () => {
    const ran = run({ resolved: { strict: true, ...STRICTEST } });
    expect(ran.answer.written).toStrictEqual({
      file: "tsconfig-baseline.json",
      added: [],
      accepted: [],
      entries: 0,
      debt: 0,
    });
    expect(ran.writes.map(({ file }) => file)).toStrictEqual(["tsconfig-baseline.json"]);
    expect(ran.asked).not.toContain("configText");
    expect(ran.edits).toStrictEqual([]);
  });
});

describe("init writes the configuration first, then the baseline", () => {
  test("the edit's result under the configuration's name, then its own baseline file", () => {
    const ran = run({ resolved: { strict: true }, project: "tsconfig.test.json" });
    expect(ran.writes.map(({ file, kind }) => [file, kind])).toStrictEqual([
      ["tsconfig.test.json", "config"],
      ["tsconfig.test-baseline.json", "baseline"],
    ]);
    expect(ran.writes[0]?.text.startsWith(`${CONFIG_TEXT} + `)).toBe(true);
    // tsconfig-baseline.json, which may be legacy, then the configuration's own file.
    expect(ran.asked).toStrictEqual([
      "stdin",
      "namedConfig",
      "installedTypescript",
      "baselineText",
      "baselineText",
      "configText",
    ]);
  });

  test("an ok answer naming the TypeScript, with nothing looser, stale or unreasoned", () => {
    const ran = run({ resolved: { strict: true } });
    expect(ran.answer).toMatchObject({
      tool: "tsconfig",
      command: "init",
      ok: true,
      config: "tsconfig.json",
      typescript: "7.0.2",
      looser: [],
      stale: [],
      unreasoned: [],
    });
    expect(ran.answer).not.toHaveProperty("refused");
    expect(ran.answer).not.toHaveProperty("newestSet");
  });

  test("a newer TypeScript is held to the newest set, and the answer says so", () => {
    const ran = run({ resolved: { strict: true }, typescript: "9.1.0" });
    expect(ran.answer).toMatchObject({ ok: true, typescript: "9.1.0", newestSet: "7.0" });
  });
});

describe("init beside other configurations", () => {
  const listed = baselineOf(
    ["tsconfig.json"],
    [entry("skipLibCheck", "A dependency's types fail."), entry("noEmit", "Built elsewhere.")],
  );

  test("writes the configuration's own file only, leaving tsconfig-baseline.json as it is", () => {
    const ran = run({
      resolved: { strict: true, noUnusedParameters: false },
      project: "tsconfig.test.json",
      baseline: listed,
    });
    const file = "tsconfig.test-baseline.json";
    expect(ran.writes.map((write) => write.file)).toStrictEqual(["tsconfig.test.json", file]);
    expect(writtenBaseline(ran, file)).toStrictEqual({
      configs: ["tsconfig.test.json"],
      entries: [entry("noUnusedParameters", "debt", "tsconfig.test.json")],
    });
    expect(ran.answer.written).toMatchObject({ file, entries: 1, debt: 1 });
  });

  test("refuses a configuration the baseline lists, naming prune, and writes nothing", () => {
    const ran = run({ resolved: { strict: true }, baseline: listed });
    expect(refusalIn(ran)).toStrictEqual({
      reason: "already-listed",
      message:
        "tsconfig-baseline.json already holds tsconfig.json; `init` runs once per configuration. Run `holdline tsconfig prune` to lower it (pipe `tsc --showConfig -p tsconfig.json` into `holdline tsconfig prune`).",
    });
    expect(ran.writes).toStrictEqual([]);
    expect(ran.answer.ok).toBe(false);
    expect(ran.asked).not.toContain("configText");
  });
});

describe("init refuses, writing nothing", () => {
  test.each([
    { name: "a baseline it cannot read", baseline: "{oops", reason: "baseline-unreadable" },
    {
      name: "a baseline with two entries for one option",
      baseline: baselineOf(["tsconfig.json"], [entry("skipLibCheck"), entry("skipLibCheck", "x")]),
      reason: "duplicate-entries",
    },
    {
      name: "a legacy baseline",
      baseline: baselineOf(["a.json", "tsconfig.json"]),
      reason: "legacy-baseline",
    },
  ])("$name: $reason", ({ baseline, reason }) => {
    const ran = run({ resolved: { strict: true }, baseline });
    expect(refusalIn(ran).reason).toBe(reason);
    expect(ran.writes).toStrictEqual([]);
  });

  test("an empty stdin, before the configuration, the version or the baseline is asked", () => {
    const ran = run({ resolved: {}, stdin: { kind: "text", text: "" } });
    expect(refusalIn(ran).reason).toBe("stdin-empty");
    expect(ran.asked).toStrictEqual(["stdin"]);
    expect(ran.writes).toStrictEqual([]);
  });
});
