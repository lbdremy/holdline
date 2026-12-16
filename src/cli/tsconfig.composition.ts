// The wiring of `holdline tsconfig`: the adapters each use case reads through, in the working
// directory, chosen here and handed to the commands of src/cli/tsconfig.command.ts. The named
// configuration joins two adapters: its text from the file, its options from jsonc-parser.
import { Effect } from "effect";
import { addCompilerOptions, compilerOptionsOf } from "../adapters/engines/jsonc.js";
import {
  baselineExists,
  readBaseline,
  removeBaseline,
  writeBaseline,
} from "../adapters/system/baselineFile.js";
import { readConfigFile, writeConfigFile } from "../adapters/system/configFile.js";
import { installedTypescript } from "../adapters/system/installedTypescript.js";
import { baselineAt } from "../adapters/system/git.js";
import { readStdin } from "../adapters/system/stdin.js";
import { BASELINE_FILE } from "../core/tsconfig/index.js";
import type { NamedConfig } from "../core/tsconfig/index.js";
import { tsconfigGroup } from "./tsconfig.command.js";
import type { TsconfigInputs } from "./tsconfig.command.js";

/** The configuration `project` names: missing, or its text read with comments. */
const namedConfig = (project: string): Effect.Effect<NamedConfig> =>
  Effect.map(readConfigFile(project), (text): NamedConfig =>
    text === null ? { kind: "missing" } : compilerOptionsOf(text),
  );

/** What `check`, `init` and `raise` read for a call: stdin, the named configuration, the installed
 *  TypeScript, and the baseline of the working directory. */
const workingFor = ({
  project,
  typescript,
}: Parameters<TsconfigInputs["init"]>[0]): Omit<
  ReturnType<TsconfigInputs["check"]>,
  "base" | "baselineAtBase"
> => ({
  project,
  typescript,
  stdin: readStdin,
  namedConfig,
  installedTypescript: () => installedTypescript(),
  baselineText: (file) => readBaseline(file),
});

/** `check`'s inputs for a call and a base: what it reads of the working directory, and a baseline
 *  file committed at a ref. */
const checkFor: TsconfigInputs["check"] = (call, base) => ({
  ...workingFor(call),
  base,
  baselineAtBase: (ref, file) => baselineAt(ref, file),
});

/** `init`'s inputs for a call: what it reads of the working directory, the named configuration's
 *  text (empty if it vanished since it was read) and the edit of a configuration's text. */
const initFor: TsconfigInputs["init"] = (call) => ({
  ...workingFor(call),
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

/** `raise`'s inputs for a call and a reason: what every command reads of the working directory,
 *  with a baseline file committed at HEAD. */
const raiseFor: TsconfigInputs["raise"] = (call, reason) => ({
  ...workingFor(call),
  reason,
  baselineAtHead: (file) => baselineAt("HEAD", file),
});

/** The `tsconfig` group, each use case reading through the adapters of the working directory. */
export const tsconfig: ReturnType<typeof tsconfigGroup> = tsconfigGroup({
  check: checkFor,
  init: initFor,
  prune: pruneFor,
  raise: raiseFor,
  split: {
    baselineText: (file) => readBaseline(file),
    baselineExists: (file) => baselineExists(file),
  },
  writeFile: ({ file, kind, text }) =>
    kind === "baseline" ? writeBaseline(file, text) : writeConfigFile(file, text),
  removeBaseline: (file) => removeBaseline(file),
});
