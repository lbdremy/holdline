// The wiring of `holdline tsconfig`: the adapters each use case reads through, in the working
// directory, chosen here and handed to the commands of src/cli/tsconfig.command.ts. The named
// configuration joins two adapters: its text from the file, its options from jsonc-parser.
import { Effect } from "effect";
import { addCompilerOptions, compilerOptionsOf } from "../adapters/engines/jsonc.js";
import { readBaseline, writeBaseline } from "../adapters/system/baselineFile.js";
import { readConfigFile, writeConfigFile } from "../adapters/system/configFile.js";
import { installedTypescript } from "../adapters/system/installedTypescript.js";
import { baselineAt } from "../adapters/system/git.js";
import { readStdin } from "../adapters/system/stdin.js";
import type { Group } from "../commands/contract/index.js";
import { BASELINE_FILE } from "../core/tsconfig/index.js";
import type { NamedConfig } from "../core/tsconfig/index.js";
import { tsconfigGroup } from "./tsconfig.command.js";
import type { TsconfigInputs } from "./tsconfig.command.js";

/** The configuration `project` names: missing, or its text read with comments. */
const namedConfig = (project: string): Effect.Effect<NamedConfig> =>
  Effect.map(readConfigFile(project), (text): NamedConfig =>
    text === null ? { kind: "missing" } : compilerOptionsOf(text),
  );

/** `check`'s inputs for a call: stdin, the named configuration, the installed TypeScript, and the
 *  baseline of the working directory. */
const checkFor: TsconfigInputs["check"] = ({ project, typescript }) => ({
  project,
  typescript,
  stdin: readStdin,
  namedConfig,
  installedTypescript: () => installedTypescript(),
  baselineText: () => readBaseline(BASELINE_FILE),
});

/** `init`'s inputs for a call: `check`'s, the named configuration's text (empty if it vanished
 *  since it was read) and the edit of a configuration's text. */
const initFor: TsconfigInputs["init"] = (call) => ({
  ...checkFor(call),
  configText: () => Effect.map(readConfigFile(call.project), (text) => text ?? ""),
  addOptions: addCompilerOptions,
});

/** `prune`'s inputs for a call and a base: what every command reads, with the baselines
 *  committed at the base and at HEAD, never the working copy's. */
const pruneFor: TsconfigInputs["prune"] = ({ project, typescript }, base) => ({
  project,
  typescript,
  stdin: readStdin,
  namedConfig,
  installedTypescript: () => installedTypescript(),
  base,
  baselineAtBase: () => baselineAt(base, BASELINE_FILE),
  baselineAtHead: () => baselineAt("HEAD", BASELINE_FILE),
});

/** The `tsconfig` group, each use case reading through the adapters of the working directory. */
export const tsconfig: Group<never, unknown> = tsconfigGroup({
  check: checkFor,
  init: initFor,
  prune: pruneFor,
  writeFile: (file, text) =>
    file === BASELINE_FILE ? writeBaseline(file, text) : writeConfigFile(file, text),
});
