// The `prune` use case, on plain inputs: what it keeps of the base's file, what it drops of the
// checked configuration, what HEAD caps, the order of its refusals, and the one file it writes.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import { heldBy } from "../../contracts/testing/heldTsconfigBaseline.js";
import { writeTsconfigBaselineV010 } from "../../contracts/testing/tsconfigBaselineV010.js";
import type { BaselineAtBase, Stdin } from "../baseline/index.js";
import { prune } from "./index.js";
import type { Decision, PruneInputs } from "./index.js";

type Entry = Parameters<typeof writeTsconfigBaselineV010>[0]["entries"][number];

const ROOT = "tsconfig.json";
const ROOT_FILE = "tsconfig-baseline.json";
const TEST = "tsconfig.test.json";
const TEST_FILE = "tsconfig.test-baseline.json";

const entry = (option: string, reason = "debt", config = ROOT): Entry => ({
  config,
  option,
  reason,
});

/** The 0.3.0 file of `config` holding `entries`. */
const ownOf = (config: string, entries: readonly Entry[] = []): string =>
  holdline.write("tsconfig-baseline", {
    config,
    entries: entries.map(({ option, reason }) => ({ option, reason })),
  });

/** A 0.1.0 file as holdline 0.2.0 wrote it. */
const legacyOf = (configs: readonly string[], entries: readonly Entry[] = []): string =>
  writeTsconfigBaselineV010({ configs, entries });

const COMMIT = "0123456789abcdef0123456789abcdef01234567";

/** The files a commit holds, by path. */
type Files = Readonly<Record<string, string>>;

/** A project as the inputs answer it: the files its base commits (`null`: the base names no
 *  commit) and those HEAD commits (the base's, unless given). */
interface Project {
  readonly resolved: Readonly<Record<string, boolean>>;
  readonly project?: string;
  readonly base?: string;
  readonly stdin?: Stdin;
  readonly atBase: Files | null;
  readonly atHead?: Files;
}

/** What `files` answers for `file`. */
function committedIn(files: Files | null, file: string): BaselineAtBase {
  if (files === null) {
    return { kind: "unresolved" };
  }
  const text = files[file];
  return text === undefined
    ? { kind: "missing", commit: COMMIT }
    : { kind: "text", commit: COMMIT, text };
}

/** `prune` run on `project`, and what it asked. */
function run(project: Project): Decision & { readonly asked: readonly string[] } {
  const asked: string[] = [];
  const answer = <T>(name: string, value: T): Effect.Effect<T> =>
    Effect.sync(() => {
      asked.push(name);
      return value;
    });
  const piped: Stdin = {
    kind: "text",
    text: JSON.stringify({ compilerOptions: project.resolved }),
  };
  const base = project.base ?? "HEAD";
  const atHead = project.atHead ?? project.atBase;
  const inputs: PruneInputs = {
    project: project.project ?? ROOT,
    typescript: "7.0.2",
    base,
    stdin: () => answer("stdin", project.stdin ?? piped),
    namedConfig: () => answer("namedConfig", { kind: "read", options: project.resolved }),
    installedTypescript: () =>
      answer("installedTypescript", { kind: "version", version: "7.0.2", file: "package.json" }),
    baselineAt: (ref, file) =>
      answer(`${ref} ${file}`, committedIn(ref === "HEAD" ? atHead : project.atBase, file)),
  };
  return { ...Effect.runSync(prune(inputs)), asked };
}

/** The one file a decision writes, read; a decision that writes any other number fails. */
function written(decision: Decision): {
  readonly file: string;
  readonly held: ReturnType<typeof heldBy>;
} {
  const [only, ...others] = decision.writes;
  if (only === undefined || others.length > 0) {
    throw new Error(`prune wrote ${String(decision.writes.length)} files`);
  }
  return { file: only.file, held: heldBy(only.text) };
}

const refusalIn = ({ answer }: Decision): { readonly reason: string; readonly message: string } =>
  answer.refused ?? { reason: "none", message: "" };

/** `strict: true`, `skipLibCheck` back to false, `noUnusedLocals` still off. */
const RESOLVED = { strict: true, skipLibCheck: false, noUnusedLocals: false };

const ROOT_ENTRIES = [
  entry("noUnusedLocals", "Tests declare locals."),
  entry("skipLibCheck", "A dependency's types fail."),
];
const TEST_ENTRIES = [entry("skipLibCheck", "Tests too.", TEST)];

/** Both configurations, each in its own file. */
const SPLIT: Files = {
  [ROOT_FILE]: ownOf(ROOT, ROOT_ENTRIES),
  [TEST_FILE]: ownOf(TEST, TEST_ENTRIES),
};

/** The same two configurations in one legacy file, as holdline 0.2.0 wrote it. */
const LEGACY: Files = { [ROOT_FILE]: legacyOf([ROOT, TEST], [...ROOT_ENTRIES, ...TEST_ENTRIES]) };

describe("prune lowers the checked configuration's own file, keeping the rest as the base has it", () => {
  test("drops the entries no longer needed, keeps the others with their reasons, adds none", () => {
    const ran = run({ resolved: RESOLVED, atBase: SPLIT });
    expect(written(ran)).toStrictEqual({
      file: ROOT_FILE,
      held: { configs: [ROOT], entries: [entry("noUnusedLocals", "Tests declare locals.")] },
    });
    expect(ran.answer).toMatchObject({
      tool: "tsconfig",
      command: "prune",
      ok: true,
      config: ROOT,
      baseline: { entries: 2, debt: 0 },
      pruned: {
        base: "HEAD",
        dropped: [{ option: "skipLibCheck", reason: "A dependency's types fail." }],
      },
      looser: [],
      stale: [],
      unreasoned: [],
    });
  });

  test("writes a named configuration's own file alone, at 0.3.0", () => {
    const ran = run({ resolved: RESOLVED, project: TEST, atBase: SPLIT });
    expect(ran.writes).toStrictEqual([{ file: TEST_FILE, kind: "baseline", text: ownOf(TEST) }]);
  });

  test("an option nothing asks for is dropped too, and a file at the strictest is written empty", () => {
    const ran = run({
      resolved: { strict: true },
      atBase: { [ROOT_FILE]: ownOf(ROOT, [entry("notAnOption", "x")]) },
    });
    expect(written(ran).held).toStrictEqual({ configs: [ROOT], entries: [] });
    expect(ran.answer.pruned?.dropped).toStrictEqual([{ option: "notAnOption", reason: "x" }]);
  });

  test("keeps only the entries HEAD also holds, with the base's reasons", () => {
    const ran = run({
      resolved: RESOLVED,
      base: "main",
      atBase: SPLIT,
      atHead: {
        [ROOT_FILE]: ownOf(ROOT, [entry("noUnusedLocals", "Changed at HEAD.")]),
      },
    });
    expect(written(ran).held.entries).toStrictEqual([
      entry("noUnusedLocals", "Tests declare locals."),
    ]);
    expect(ran.answer.pruned?.base).toBe("main");
  });

  test("an entry only HEAD has is never written", () => {
    const ran = run({
      resolved: { strict: true, noUnusedLocals: false },
      base: "main",
      atBase: { [ROOT_FILE]: ownOf(ROOT) },
      atHead: { [ROOT_FILE]: ownOf(ROOT, [entry("noUnusedLocals")]) },
    });
    expect(written(ran).held.entries).toStrictEqual([]);
    expect(ran.answer.pruned?.dropped).toStrictEqual([]);
  });

  const LOCALS = [entry("noUnusedLocals", "Tests declare locals.")];
  const SINGLE: Files = { [ROOT_FILE]: legacyOf([ROOT], ROOT_ENTRIES) };

  test.each([
    { read: "a 0.1.0 file of it alone", at: SINGLE, project: ROOT, file: ROOT_FILE, kept: LOCALS },
    { read: "a legacy base's slice", at: LEGACY, project: ROOT, file: ROOT_FILE, kept: LOCALS },
    { read: "a legacy base's slice", at: LEGACY, project: TEST, file: TEST_FILE, kept: [] },
  ])("$project, read from $read, is written at 0.3.0", ({ at, project, file, kept }) => {
    const ran = run({ resolved: RESOLVED, project, base: "main", atBase: at, atHead: SPLIT });
    expect(ran.writes).toStrictEqual([{ file, kind: "baseline", text: ownOf(project, kept) }]);
  });
});

describe("prune refuses, writing nothing, in order", () => {
  test("an empty stdin, before anything else is asked", () => {
    const ran = run({
      resolved: {},
      stdin: { kind: "text", text: "" },
      atBase: SPLIT,
    });
    expect(refusalIn(ran).reason).toBe("stdin-empty");
    expect(ran.asked).toStrictEqual(["stdin"]);
    expect(ran.writes).toStrictEqual([]);
    expect(ran.answer.ok).toBe(false);
  });

  test("a legacy HEAD, before the base is read", () => {
    const ran = run({ resolved: RESOLVED, base: "nope", atBase: null, atHead: LEGACY });
    expect(refusalIn(ran).reason).toBe("legacy-baseline");
    expect(ran.asked.filter((name) => name.startsWith("nope "))).toStrictEqual([]);
    expect(ran.writes).toStrictEqual([]);
  });

  test("a base that names no commit", () => {
    const ran = run({ resolved: RESOLVED, base: "nope", atBase: null, atHead: SPLIT });
    expect(refusalIn(ran).reason).toBe("base-unresolved");
    expect(refusalIn(ran).message).toContain("`nope`");
    expect(ran.writes).toStrictEqual([]);
  });

  test.each([
    {
      name: "a base without the configuration's file",
      project: {
        atBase: { [ROOT_FILE]: ownOf(ROOT) },
        base: "main",
        atHead: SPLIT,
        project: TEST,
      },
      reason: "no-baseline",
      says: [`no ${TEST_FILE} committed at \`main\``, "holdline tsconfig init"],
    },
    {
      name: "a HEAD without it, the base holding it",
      project: { atBase: SPLIT, base: "main", atHead: {}, project: TEST },
      reason: "no-baseline",
      says: [`no ${TEST_FILE} committed at \`HEAD\``],
    },
    {
      name: "a legacy root at the base that does not list it",
      project: {
        atBase: { [ROOT_FILE]: legacyOf([ROOT, "a.json"]) },
        base: "main",
        atHead: SPLIT,
        project: TEST,
      },
      reason: "no-baseline",
      says: [`no ${TEST_FILE} committed at \`main\``],
    },
    {
      name: "a base file naming another configuration",
      project: {
        atBase: { [TEST_FILE]: ownOf(ROOT) },
        base: "main",
        atHead: SPLIT,
        project: TEST,
      },
      reason: "not-listed",
      says: [`${TEST_FILE} at \`main\``, `names ${ROOT}, not ${TEST}`],
    },
    {
      name: "a HEAD file naming another configuration",
      project: { atBase: SPLIT, base: "main", atHead: { [TEST_FILE]: ownOf(ROOT) }, project: TEST },
      reason: "not-listed",
      says: [`${TEST_FILE} at \`HEAD\``],
    },
  ])("$name: $reason", ({ project, reason, says }) => {
    const ran = run({ resolved: RESOLVED, ...project });
    expect(refusalIn(ran).reason).toBe(reason);
    expect(says.filter((part) => !refusalIn(ran).message.includes(part))).toStrictEqual([]);
    expect(ran.writes).toStrictEqual([]);
  });

  const BROKEN: Files = { [ROOT_FILE]: "{oops" };
  const REPEATED: Files = {
    [ROOT_FILE]: ownOf(ROOT, [entry("skipLibCheck"), entry("skipLibCheck", "x")]),
  };

  test.each([
    { at: "main", atBase: BROKEN, atHead: SPLIT, reason: "baseline-unreadable" },
    { at: "main", atBase: REPEATED, atHead: SPLIT, reason: "duplicate-entries" },
    { at: "HEAD", atBase: SPLIT, atHead: BROKEN, reason: "baseline-unreadable" },
  ])("a file at $at that cannot be used: $reason", ({ at, atBase, atHead, reason }) => {
    const ran = run({ resolved: RESOLVED, base: "main", atBase, atHead });
    expect(refusalIn(ran).reason).toBe(reason);
    expect(refusalIn(ran).message).toContain(`${ROOT_FILE} at \`${at}\``);
    expect(ran.writes).toStrictEqual([]);
  });
});
