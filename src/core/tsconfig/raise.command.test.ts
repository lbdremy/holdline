// The `raise` use case, on plain inputs: what it adds to the checked configuration, what it keeps,
// the order of its refusals, and when it writes the one file.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import type { BaselineAtBase, Stdin } from "../baseline/index.js";
import { raise } from "./index.js";
import type { Decision, RaiseInputs } from "./index.js";

type Entry = Parameters<typeof holdline.write<"tsconfig-baseline">>[1]["entries"][number];

/** What the inputs were asked, in order. */
type Asked = "stdin" | "namedConfig" | "installedTypescript" | "baselineAtHead" | "baselineText";

const entry = (option: string, reason = "debt", config = "tsconfig.json"): Entry => ({
  config,
  option,
  reason,
});

const BOTH = ["tsconfig.json", "tsconfig.test.json"];

const baselineOf = (entries: readonly Entry[], configs: readonly string[] = BOTH): string =>
  holdline.write("tsconfig-baseline", { configs, entries });

const OTHER = entry("noUnusedLocals", "Tests declare locals.", "tsconfig.test.json");
const NEEDED = entry("skipLibCheck", "A dependency's types fail.");
const GONE = entry("noUnusedParameters", "Handlers ignore arguments.");

const HEAD_BASELINE = baselineOf([NEEDED, GONE, OTHER]);

/** `skipLibCheck` accepted, `noUnusedLocals` newly looser, `noUnusedParameters` on again. */
const RESOLVED = {
  strict: true,
  skipLibCheck: true,
  noUnusedLocals: false,
  noUnusedParameters: true,
};

const COMMIT = "0123456789abcdef0123456789abcdef01234567";

const at = (body: string): BaselineAtBase => ({ kind: "text", commit: COMMIT, text: body });

/** A project as the inputs answer it; `working` is HEAD's text unless given. */
interface Project {
  readonly project?: string;
  readonly reason?: string;
  readonly stdin?: Stdin;
  readonly atHead?: BaselineAtBase;
  readonly working?: string | null;
}

/** `raise` run on `project`, and what it asked. */
function run(project: Project = {}): Decision & { readonly asked: readonly Asked[] } {
  const asked: Asked[] = [];
  const answer = <T>(name: Asked, value: T): Effect.Effect<T> =>
    Effect.sync(() => {
      asked.push(name);
      return value;
    });
  const piped: Stdin = { kind: "text", text: JSON.stringify({ compilerOptions: RESOLVED }) };
  const inputs: RaiseInputs = {
    project: project.project ?? "tsconfig.json",
    typescript: "7.0.2",
    reason: project.reason ?? null,
    stdin: () => answer("stdin", project.stdin ?? piped),
    namedConfig: () => answer("namedConfig", { kind: "read", options: RESOLVED }),
    installedTypescript: () =>
      answer("installedTypescript", { kind: "version", version: "7.0.2", file: "package.json" }),
    baselineAtHead: () => answer("baselineAtHead", project.atHead ?? at(HEAD_BASELINE)),
    baselineText: () =>
      answer("baselineText", project.working === undefined ? HEAD_BASELINE : project.working),
  };
  return { ...Effect.runSync(raise(inputs)), asked };
}

/** The text a decision writes, empty when it writes none. */
const textOf = ({ writes }: Decision): string => writes[0]?.text ?? "";

/** The baseline a decision writes, read; a decision that writes none fails the test. */
function written(decision: Decision): {
  readonly configs: readonly string[];
  readonly entries: readonly Entry[];
} {
  const read = holdline.parse["tsconfig-baseline"](textOf(decision));
  if (!read.ok) {
    throw new Error("no baseline was written");
  }
  return read.value;
}

describe("raise", () => {
  test("adds what is newly looser and keeps every other entry and the configs list", () => {
    const decision = run();
    const { configs, entries } = written(decision);
    expect(decision.writes.map(({ file }) => file)).toStrictEqual(["tsconfig-baseline.json"]);
    expect(configs).toStrictEqual(BOTH);
    expect(entries).toContainEqual(entry("noUnusedLocals"));
    expect(entries).toContainEqual(NEEDED);
    expect(entries).toContainEqual(GONE);
    expect(entries.filter(({ config }) => config === "tsconfig.test.json")).toStrictEqual([OTHER]);
    expect(decision.answer.raised?.from).toStrictEqual({ ref: "HEAD", commit: COMMIT });
    expect(decision.answer.raised?.added).toContainEqual({
      option: "noUnusedLocals",
      reason: "debt",
    });
    expect(decision.answer.raised?.gone).toStrictEqual([
      { option: "noUnusedParameters", reason: GONE.reason },
    ]);
  });

  test("gives --reason to the added entries only", () => {
    const { entries } = written(run({ reason: "Turned on." }));
    expect(entries).toContainEqual(entry("noUnusedLocals", "Turned on."));
    expect(entries).toContainEqual(NEEDED);
  });

  test("writes nothing over a working copy that holds the raise already", () => {
    const first = run();
    const again = run({ working: textOf(first) });
    expect(again.writes).toStrictEqual([]);
    expect(again.answer).toStrictEqual(first.answer);
  });

  test.each([
    { copy: "absent", working: null },
    { copy: "unparsable", working: "{oops" },
    { copy: "with a reason edited", working: baselineOf([entry("skipLibCheck"), GONE, OTHER]) },
    {
      copy: "with its configs reordered",
      working: baselineOf([NEEDED, GONE, OTHER], ["tsconfig.test.json", "tsconfig.json"]),
    },
  ])("refuses a working copy $copy", ({ working }) => {
    const decision = run({ working });
    expect(decision.answer.refused?.reason).toBe("baseline-modified");
    expect(decision.writes).toStrictEqual([]);
  });

  test.each([
    { refused: "stdin-empty", project: { stdin: { kind: "text", text: "" } as const } },
    { refused: "no-baseline", project: { atHead: { kind: "unresolved" } as const } },
    { refused: "baseline-unreadable", project: { atHead: at("{oops") } },
    { refused: "duplicate-entries", project: { atHead: at(baselineOf([NEEDED, NEEDED])) } },
    { refused: "not-listed", project: { project: "tsconfig.e2e.json" } },
  ])("refuses $refused before reading the working copy", ({ refused, project }) => {
    const decision = run({ ...project, working: "{oops" });
    expect(decision.answer.refused?.reason).toBe(refused);
    expect(decision.writes).toStrictEqual([]);
    expect(decision.asked).not.toContain("baselineText");
  });
});
