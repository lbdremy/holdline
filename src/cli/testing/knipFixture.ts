// The project the Knip tests run Knip on, the reporter that records what Knip hands a reporter, and
// that recording. The project is written byte for byte from here into a temporary folder: an
// unused file, export, enum member and dependency, an unlisted and an unresolved import, a value
// exported twice (`export const b = a;`, which Knip 6.53.0 reports as the duplicate `a|b` and as
// the unused export `b`), an unused type rated `warn` that is never a finding, and an entry that
// matches no file, for the `entry-empty` hint.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Schema } from "effect";
import { commitAll, git } from "../../adapters/testing/fixtureRepository.js";

/** The fixture project: each file's path from the project's root, and its text. */
export const KNIP_FIXTURE: Readonly<Record<string, string>> = {
  "package.json": `${JSON.stringify({
    name: "knip-fixture",
    version: "1.0.0",
    private: true,
    type: "module",
    dependencies: { "left-pad": "1.3.0" },
  })}\n`,
  "knip.json": `${JSON.stringify({
    entry: ["src/index.ts", "src/nope.ts"],
    project: ["src/**/*.ts"],
    rules: { types: "warn" },
  })}\n`,
  "src/index.ts": [
    'import { used } from "./a.js";',
    'import { usedB } from "./b.js";',
    'import { a } from "./dup.js";',
    'import { Color } from "./shapes.js";',
    'import type { Kept } from "./types.js";',
    "",
    `export const main = (kept: Kept): string => \`\${used}\${String(usedB)}\${String(a)}\${Color.Red}\${kept}\`;`,
    "",
  ].join("\n"),
  "src/a.ts": [
    'import pad from "lodash";',
    'import { missing } from "./missing.js";',
    "",
    `export const used = \`\${String(pad)}\${String(missing)}\`;`,
    "",
  ].join("\n"),
  "src/b.ts": "export const usedB = 1;\nexport const unusedB = 2;\n",
  "src/dup.ts": "export const a = 1;\nexport const b = a;\n",
  "src/shapes.ts": 'export enum Color {\n  Red = "red",\n  Teal = "teal",\n}\n',
  "src/types.ts": "export type Kept = string;\nexport type UnusedType = number;\n",
  "src/orphan.ts": "export const orphan = 1;\n",
};

/** A second project, for the two modes: `onlyTested` is used only by a test, which the default run
 *  takes as an entry and the production run (`--production --strict`) does not, so only the
 *  production run reports `src/c.ts exports onlyTested`. `parseLegacy` is unused in both. */
export const KNIP_MODES_FIXTURE: Readonly<Record<string, string>> = {
  "package.json": `${JSON.stringify({
    name: "knip-modes-fixture",
    version: "1.0.0",
    private: true,
    type: "module",
  })}\n`,
  "knip.json": `${JSON.stringify({
    entry: ["src/index.ts!", "src/**/*.test.ts"],
    project: ["src/**/*.ts!"],
  })}\n`,
  "src/index.ts": 'import "./c.js";\nimport "./core/parse.js";\n\nexport const main = 1;\n',
  "src/c.ts": "export const onlyTested = 1;\n",
  "src/c.test.ts": 'import { onlyTested } from "./c.js";\n\nexport const tested = onlyTested;\n',
  "src/core/parse.ts": "export const parseLegacy = 1;\n",
};

/** A project whose Vitest configuration throws when Knip loads it: Knip 6.53.0 then records a
 *  configuration load error (`hasConfigLoadErrors`), still runs the reporters, and exits 2 even
 *  with `--no-exit-code`. */
export const KNIP_CONFIG_ERROR_FIXTURE: Readonly<Record<string, string>> = {
  "package.json": `${JSON.stringify({
    name: "knip-config-error-fixture",
    version: "1.0.0",
    private: true,
    type: "module",
    devDependencies: { vitest: "1.0.0" },
  })}\n`,
  "knip.json": `${JSON.stringify({ entry: ["src/index.ts"], project: ["src/**/*.ts"] })}\n`,
  "vitest.config.ts": 'throw new Error("broken config");\n',
  "src/index.ts": "export const main = 1;\n",
};

/** A reporter Knip loads by path (`--reporter ./recorder.mjs`): it writes what Knip hands it as
 *  JSON, the project's folder replaced by `<cwd>`, so no machine's path is recorded. JSON leaves
 *  out the `write` function. */
export const RECORDER = [
  "export default (options) => {",
  "  const { cwd } = options;",
  "  const relative = (key, value) =>",
  '    typeof value === "string" ? value.replaceAll(cwd, "<cwd>") : value;',
  "  options.write(JSON.stringify(options, relative, 2));",
  "};",
  "",
].join("\n");

const RECORDINGS = path.join(import.meta.dirname, "../../contracts/testing/knipReporterInput");

/** The release whose reporter input is recorded, as its recording is named. */
export const RECORDED_KNIP = "6.53.0";

/** The recorded reporter input of `RECORDED_KNIP` on the fixture, its keys by name. JSON left out
 *  its `write` function: a test that decodes it adds one. */
export function recordedInput(): Readonly<Record<string, unknown>> {
  return Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown))(
    JSON.parse(readFileSync(path.join(RECORDINGS, `${RECORDED_KNIP}.json`), "utf8")),
  );
}

/** Commits every file of `dir` as it is, making it a repository first when it is not one, so that
 *  `HEAD` names a commit for `holdline knip check --base HEAD`. */
export function commitFolder(dir: string): void {
  if (!existsSync(path.join(dir, ".git"))) {
    git(dir, ["init", "--quiet", "--initial-branch=main"]);
  }
  commitAll(dir);
}

/** Writes `files` (a path from `dir` to its text) into `dir`, creating the folders they need. */
export function writeFiles(dir: string, files: Readonly<Record<string, string>>): void {
  for (const [file, text] of Object.entries(files)) {
    const target = path.join(dir, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
}
