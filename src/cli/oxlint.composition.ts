// The wiring of `holdline oxlint`: the adapters each use case reads through, in the working
// directory, chosen here and handed to the commands of src/cli/oxlint.command.ts.
import { readComments } from "../adapters/engines/comments.js";
import { baselineExists, readBaseline, writeBaseline } from "../adapters/system/baselineFile.js";
import { baselineAt } from "../adapters/system/git.js";
import { listedFiles } from "../adapters/system/listedFiles.js";
import { readStdin } from "../adapters/system/stdin.js";
import type { Group } from "../commands/contract/index.js";
import type { CodeInputs } from "../core/oxlint/index.js";
import { oxlintGroup } from "./oxlint.command.js";
import type { OxlintInputs } from "./oxlint.command.js";

/** What every Oxlint command reads of the code: stdin, the files git lists, their comments. */
const code: CodeInputs = {
  stdin: readStdin,
  listed: () => listedFiles(),
  comments: (files) => readComments(files),
};

/** `prune`'s inputs for `base`: the baseline committed there, capped by HEAD's. */
const pruneFrom: OxlintInputs["prune"] = (base) => ({
  ...code,
  base,
  baselineAtBase: () => baselineAt(base),
  baselineAtHead: () => baselineAt("HEAD"),
});

/** The `oxlint` group, each use case reading through the adapters of the working directory. */
export const oxlint: Group<never, unknown> = oxlintGroup({
  check: { ...code, baselineText: () => readBaseline() },
  init: { ...code, baselineExists: () => baselineExists() },
  prune: pruneFrom,
  writeBaseline: (text) => writeBaseline(text),
});
