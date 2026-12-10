import { Result } from "effect";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import {
  CURRENT_RENAMED_FILE,
  FROZEN_RENAMED_FILE,
  fixtureModules,
} from "../../contracts/testing/fixtureModules.js";
import {
  checkHistory,
  digestOf,
  readLock,
  repositoryModules,
} from "../../contracts/testing/history.js";
import { applyOpening, openVersion, planOpening } from "./opening.js";
import { scratchRelease } from "./scratchRelease.js";

const OXLINT = { name: "oxlint-baseline", stamp: "0.2.0" };
const DEFINITION = "src/contracts/oxlintBaseline.ts";
const FROZEN = "src/contracts/frozen/oxlint-baseline";

/** The scratch modules re-export in-repository shapes by absolute path. */
const MODULE_010 = `export { FixtureRenamedV010 as OxlintBaselineV010 } from ${JSON.stringify(FROZEN_RENAMED_FILE)};\n`;
const MODULE_020 = `export { FixtureRenamed as OxlintBaselineV020, upgrade } from ${JSON.stringify(CURRENT_RENAMED_FILE)};\n`;
const MODULE_030 = MODULE_020.replace("OxlintBaselineV020", "OxlintBaselineV030");

/** The definition of `oxlint-baseline` at `stamp`, with a frozen 0.1.0 entry that stays as it is. */
function definition(stamp: string): string {
  const shape = `OxlintBaselineV${stamp.replaceAll(".", "")}`;
  return `import { OxlintBaselineV010 } from "./frozen/oxlint-baseline/v0.1.0.js";
import { ${shape}, upgrade } from "./frozen/oxlint-baseline/v${stamp}.js";

export const oxlintBaseline = {
  name: "oxlint-baseline",
  stamp: "${stamp}",
  shape: ${shape},
  frozen: [kit.frozen({ stamp: "0.1.0", shape: OxlintBaselineV010, upgrade })],
};
`;
}

const manifest = (version: string): string =>
  `{\n  "name": "scratch",\n  "version": "${version}"\n}\n`;

const LOCK = `${JSON.stringify({ formats: { "oxlint-baseline": { "0.1.0": digestOf(MODULE_010) } } })}\n`;

/** A generator that records that it ran, in the folder it ran in. */
function generator(word: string): { command: string; args: string[] } {
  const script = `require("node:fs").appendFileSync("generated.txt", "${word};")`;
  return { command: process.execPath, args: ["-e", script] };
}

const GENERATE = [generator("schemas"), generator("usage"), generator("reference")];

let scratch: ReturnType<typeof scratchRelease>;

beforeEach(() => {
  scratch = scratchRelease();
  scratch.write({
    "package.json": manifest("0.2.0"),
    "history.lock.json": LOCK,
    [DEFINITION]: definition("0.2.0"),
    [`${FROZEN}/v0.1.0.ts`]: MODULE_010,
    [`${FROZEN}/v0.2.0.ts`]: MODULE_020,
  });
  scratch.commit();
  scratch.tag("v0.1.0");
});

afterEach(() => {
  scratch.remove();
});

/** Opens `version` in the scratch repository, its lines captured. */
function open(
  version: string,
  options: Partial<Pick<Parameters<typeof openVersion>[0], "formats" | "generators">> = {},
): { readonly code: number; readonly out: string[]; readonly err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  const code = openVersion(
    {
      root: scratch.root,
      env: scratch.env,
      version,
      formats: [OXLINT],
      generators: GENERATE,
      ...options,
    },
    {
      out: (line): void => {
        out.push(line);
      },
      err: (line): void => {
        err.push(line);
      },
    },
  );
  return { code, out, err };
}

/** The history check's failures in the scratch repository, its format at 0.3.0 and opened so. */
async function historyFailures(): Promise<unknown> {
  const frozen = {
    stamp: "0.1.0",
    shape: fixtureModules.shapeOf("fixture-renamed", "0.1.0"),
    upgrade: fixtureModules.upgradeOf("fixture-renamed", "0.3.0"),
  };
  const registry = {
    parse: {
      "oxlint-baseline": {
        kind: "written" as const,
        stamp: "0.3.0",
        shape: fixtureModules.shapeOf("fixture-renamed", "0.3.0"),
        frozen: [frozen],
      },
    },
  };
  const lock = Result.getOrThrow(readLock(scratch.read("history.lock.json")));
  const modules = await repositoryModules(scratch.root, lock, registry);
  return checkHistory({ registry, lock, opened: "0.3.0", ...modules });
}

describe("re-opening a cycle", () => {
  test("moves the version, the notes and the unreleased stamp, and commits nothing", async () => {
    const notes = "# holdline 0.2.0\n\n- A change.\n\n## More\n";
    scratch.write({ "docs/releases/0.2.0.md": notes });
    scratch.commit();
    const before = scratch.snapshot();

    expect(open("0.3.0")).toStrictEqual({
      code: 0,
      out: [
        "✓ package.json: 0.2.0 → 0.3.0",
        "✓ docs/releases/0.2.0.md → docs/releases/0.3.0.md",
        `✓ restamped oxlint-baseline 0.2.0 → 0.3.0 (${FROZEN}/v0.3.0.ts)`,
        "  nothing committed: commit the opening in a pull request",
      ],
      err: [],
    });
    expect(scratch.files()).toStrictEqual({
      "package.json": manifest("0.3.0"),
      "history.lock.json": LOCK,
      "docs/releases/0.3.0.md": "# holdline 0.3.0\n\n- A change.\n\n## More\n",
      [DEFINITION]: definition("0.3.0"),
      [`${FROZEN}/v0.1.0.ts`]: MODULE_010,
      [`${FROZEN}/v0.3.0.ts`]: MODULE_030,
      "generated.txt": "schemas;usage;reference;",
    });
    await expect(historyFailures()).resolves.toStrictEqual([]);
    expect(scratch.snapshot()).toMatchObject({ branches: before.branches, tags: before.tags });
  });

  test("writes a skeleton when the opened version has no notes", () => {
    const { code, out } = open("0.3.0");
    expect(code).toBe(0);
    expect(out).toContain("✓ docs/releases/0.3.0.md: # holdline 0.3.0");
    expect(scratch.read("docs/releases/0.3.0.md")).toBe("# holdline 0.3.0\n");
  });

  test("writes a skeleton after a release, and keeps the released notes", () => {
    const notes = "# holdline 0.2.0\n\n- Released.\n";
    scratch.write({ "docs/releases/0.2.0.md": notes });
    const plan = planOpening({
      root: scratch.root,
      version: "0.3.0",
      current: "0.2.0",
      formats: [OXLINT],
      lock: { formats: { "oxlint-baseline": { "0.2.0": digestOf(MODULE_020) } } },
      tags: [],
      generators: [],
      env: scratch.env,
      previousReleased: true,
    });
    Result.getOrThrow(applyOpening(Result.getOrThrow(plan)));
    expect(scratch.read("docs/releases/0.2.0.md")).toBe(notes);
    expect(scratch.read("docs/releases/0.3.0.md")).toBe("# holdline 0.3.0\n");
    expect(scratch.read(DEFINITION)).toBe(definition("0.2.0"));
  });

  test("changes nothing when the version is already the opened one", () => {
    const before = scratch.snapshot();
    expect(open("0.2.0")).toStrictEqual({
      code: 0,
      out: ["✓ 0.2.0 is already opened: nothing changed"],
      err: [],
    });
    expect(scratch.snapshot()).toStrictEqual(before);
  });

  test("exits 1 naming the generator that fails, and runs none after it", () => {
    const failing = { command: process.execPath, args: ["-e", "process.exit(3)"] };
    const { code, err } = open("0.3.0", { generators: [failing, generator("usage")] });
    expect(code).toBe(1);
    expect(err.join("\n")).toContain(`${process.execPath} -e process.exit(3) failed`);
    expect(scratch.files()).not.toHaveProperty(["generated.txt"]);
  });
});

describe("a refused opening", () => {
  /** Opens `version`: what it answered, and the repository as it then is. */
  function attempt(version: string, options: Parameters<typeof open>[1] = {}): unknown {
    return { ...open(version, options), repository: scratch.snapshot() };
  }

  /** What a refusal with `line` answers when it leaves the repository as it is now. */
  function refusal(line: string): unknown {
    return { code: 1, out: [], err: [`✗ ${line}`], repository: scratch.snapshot() };
  }

  test.each([
    ["0.1.0", "0.1.0 is released (v0.1.0): open a version above 0.1.0"],
    [
      "0.0.9",
      "0.0.9 is not above 0.1.0, the highest released version (v0.1.0): open a version above 0.1.0",
    ],
    ["0.2", "0.2 is not X.Y.Z: open a version above 0.1.0"],
  ])("changes nothing for %s", (version, line) => {
    const expected = refusal(line);
    expect(attempt(version)).toStrictEqual(expected);
  });

  test("changes nothing for a patch while a stamp is unreleased", () => {
    const expected = refusal(
      "0.2.1 is a patch, and oxlint-baseline has an unreleased stamp: a format changes only in a minor or major release; open 0.3.0",
    );
    expect(attempt("0.2.1")).toStrictEqual(expected);
  });

  test.each([
    [
      "two current stamp literals",
      `${definition("0.2.0")}const other = { stamp: "0.2.0" };\n`,
      `${DEFINITION}: 2 literals stamp: "0.2.0", not exactly one`,
    ],
    [
      "no current stamp literal",
      definition("0.2.0").replace('stamp: "0.2.0"', "stamp: CURRENT"),
      `${DEFINITION}: 0 literals stamp: "0.2.0", not exactly one`,
    ],
    [
      "no import of the stamp's module",
      definition("0.2.0").replace("./frozen/oxlint-baseline/v0.2.0.js", "./elsewhere.js"),
      `${DEFINITION}: it does not import "./frozen/oxlint-baseline/v0.2.0.js"`,
    ],
  ])("changes nothing for a definition with %s", (_case, text, line) => {
    scratch.write({ [DEFINITION]: text });
    const expected = refusal(line);
    expect(attempt("0.3.0")).toStrictEqual(expected);
  });

  test("changes nothing when the notes of the version already exist", () => {
    scratch.write({ "docs/releases/0.3.0.md": "# holdline 0.3.0\n" });
    const expected = refusal("docs/releases/0.3.0.md already exists");
    expect(attempt("0.3.0")).toStrictEqual(expected);
  });

  test("changes nothing when an unreleased stamp has no module", () => {
    const formats = [OXLINT, { name: "knip-answer", stamp: "0.2.0" }];
    const expected = refusal(
      "knip-answer: src/contracts/frozen/knip-answer/v0.2.0.ts does not exist",
    );
    expect(attempt("0.3.0", { formats })).toStrictEqual(expected);
  });
});
