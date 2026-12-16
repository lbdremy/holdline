// The `raise` use case, on plain inputs: what it adds to the checked configuration's own file, what
// it keeps, the order of its refusals, and when it writes the one file.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import { writeTsconfigBaselineV010 } from "../../contracts/testing/tsconfigBaselineV010.js";
import type { BaselineAtBase, Stdin } from "../baseline/index.js";
import { raise } from "./index.js";
import type { Decision, RaiseInputs } from "./index.js";

type Entry = Parameters<typeof writeTsconfigBaselineV010>[0]["entries"][number];

/** What the inputs were asked, in order. */
type Asked = "stdin" | "namedConfig" | "installedTypescript" | "baselineAtHead" | "baselineText";

const entry = (option: string, reason = "debt"): Entry => ({
  config: "tsconfig.json",
  option,
  reason,
});

/** A configuration's own file at 0.3.0. */
const ownOf = (entries: readonly Entry[], config = "tsconfig.json"): string =>
  holdline.write("tsconfig-baseline", {
    config,
    entries: entries.map(({ option, reason }) => ({ option, reason })),
  });

const NEEDED = entry("skipLibCheck", "A dependency's types fail.");
const GONE = entry("noUnusedParameters", "Handlers ignore arguments.");

const HEAD_BASELINE = ownOf([GONE, NEEDED]);

/** A legacy file listing two configurations. */
const LEGACY = writeTsconfigBaselineV010({
  configs: ["tsconfig.json", "tsconfig.test.json"],
  entries: [GONE, NEEDED],
});

/** `skipLibCheck` accepted, `noUnusedLocals` newly looser, `noUnusedParameters` on again. */
const RESOLVED = {
  strict: true,
  skipLibCheck: true,
  noUnusedLocals: false,
  noUnusedParameters: true,
};

const COMMIT = "0123456789abcdef0123456789abcdef01234567";

/** A project as the inputs answer it: HEAD's files by name (tsconfig.json's own unless given),
 *  and the working copy's text of the configuration's own file (HEAD_BASELINE unless given). */
interface Project {
  readonly project?: string;
  readonly reason?: string;
  readonly stdin?: Stdin;
  readonly atHead?: Readonly<Record<string, string>>;
  readonly working?: string | null;
}

/** A file as HEAD holds it. */
const committed = (files: Readonly<Record<string, string>>, file: string): BaselineAtBase => {
  const text = files[file];
  return text === undefined
    ? { kind: "missing", commit: COMMIT }
    : { kind: "text", commit: COMMIT, text };
};

/** `raise` run on `project`, and what it asked. */
function run(project: Project = {}): Decision & { readonly asked: readonly Asked[] } {
  const asked: Asked[] = [];
  const answer = <T>(name: Asked, value: T): Effect.Effect<T> =>
    Effect.sync(() => {
      asked.push(name);
      return value;
    });
  const piped: Stdin = { kind: "text", text: JSON.stringify({ compilerOptions: RESOLVED }) };
  const atHead = project.atHead ?? { "tsconfig-baseline.json": HEAD_BASELINE };
  const inputs: RaiseInputs = {
    project: project.project ?? "tsconfig.json",
    typescript: "7.0.2",
    reason: project.reason ?? null,
    stdin: () => answer("stdin", project.stdin ?? piped),
    namedConfig: () => answer("namedConfig", { kind: "read", options: RESOLVED }),
    installedTypescript: () =>
      answer("installedTypescript", { kind: "version", version: "7.0.2", file: "package.json" }),
    baselineAtHead: (file) => answer("baselineAtHead", committed(atHead, file)),
    baselineText: () =>
      answer("baselineText", project.working === undefined ? HEAD_BASELINE : project.working),
  };
  return { ...Effect.runSync(raise(inputs)), asked };
}

/** The text a decision writes, empty when it writes none. */
const textOf = ({ writes }: Decision): string => writes[0]?.text ?? "";

/** A project whose HEAD holds `text` as tsconfig.json's file. */
const rootAt = (text: string): Project => ({ atHead: { "tsconfig-baseline.json": text } });

/** The entries of the file a decision writes, after checking it names `config`; a decision that
 *  writes no readable own file fails the test. */
function writtenEntries(
  decision: Decision,
  config = "tsconfig.json",
): readonly { readonly option: string; readonly reason: string }[] {
  const read = holdline.parse["tsconfig-baseline"](textOf(decision));
  if (!read.ok || "configs" in read.value || read.value.config !== config) {
    throw new Error(`no baseline file of ${config} written`);
  }
  return read.value.entries;
}

/** An entry as a configuration's own file holds it. */
const held = ({ option, reason }: Entry): { readonly option: string; readonly reason: string } => ({
  option,
  reason,
});

describe("raise", () => {
  test("adds what is newly looser to the own file and keeps every other entry", () => {
    const decision = run();
    expect(decision.writes.map(({ file, kind }) => [file, kind])).toStrictEqual([
      ["tsconfig-baseline.json", "baseline"],
    ]);
    const entries = writtenEntries(decision);
    expect(entries).toContainEqual(held(entry("noUnusedLocals")));
    expect(entries).toContainEqual(held(NEEDED));
    expect(entries).toContainEqual(held(GONE));
    expect(decision.answer.raised?.from).toStrictEqual({ ref: "HEAD", commit: COMMIT });
    expect(decision.answer.raised?.added).toContainEqual({
      option: "noUnusedLocals",
      reason: "debt",
    });
    expect(decision.answer.raised?.gone).toStrictEqual([
      { option: "noUnusedParameters", reason: GONE.reason },
    ]);
  });

  test("writes another configuration's own file alone", () => {
    const own = ownOf([NEEDED], "tsconfig.test.json");
    const decision = run({
      project: "tsconfig.test.json",
      atHead: { "tsconfig.test-baseline.json": own },
      working: own,
    });
    expect(decision.writes.map(({ file }) => file)).toStrictEqual(["tsconfig.test-baseline.json"]);
  });

  test("rewrites a 0.1.0 file listing only tsconfig.json at 0.3.0", () => {
    const single = writeTsconfigBaselineV010({
      configs: ["tsconfig.json"],
      entries: [GONE, NEEDED],
    });
    const decision = run({ ...rootAt(single), working: single });
    const entries = writtenEntries(decision);
    expect(entries).toContainEqual(held(entry("noUnusedLocals")));
    expect(entries).toContainEqual(held(NEEDED));
    expect(entries).toContainEqual(held(GONE));
  });

  test("gives --reason to the added entries only", () => {
    const entries = writtenEntries(run({ reason: "Turned on." }));
    expect(entries).toContainEqual(held(entry("noUnusedLocals", "Turned on.")));
    expect(entries).toContainEqual(held(NEEDED));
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
    { copy: "with a reason edited", working: ownOf([entry("skipLibCheck"), GONE]) },
    { copy: "naming another configuration", working: ownOf([GONE, NEEDED], "tsconfig.test.json") },
    { copy: "turned legacy", working: LEGACY },
  ])("refuses a working copy $copy", ({ working }) => {
    const decision = run({ working });
    expect(decision.answer.refused?.reason).toBe("baseline-modified");
    expect(decision.writes).toStrictEqual([]);
  });

  test.each([
    { refused: "stdin-empty", project: { stdin: { kind: "text", text: "" } as const } },
    { refused: "legacy-baseline", project: rootAt(LEGACY) },
    { refused: "no-baseline", project: { atHead: {} } },
    { refused: "no-baseline", project: { project: "tsconfig.e2e.json" } },
    { refused: "baseline-unreadable", project: rootAt("{oops") },
    { refused: "duplicate-entries", project: rootAt(ownOf([NEEDED, NEEDED])) },
    { refused: "not-listed", project: rootAt(ownOf([NEEDED], "tsconfig.test.json")) },
  ])("refuses $refused before reading the working copy", ({ refused, project }) => {
    const decision = run({ ...project, working: "{oops" });
    expect(decision.answer.refused?.reason).toBe(refused);
    expect(decision.writes).toStrictEqual([]);
    expect(decision.asked).not.toContain("baselineText");
  });
});
