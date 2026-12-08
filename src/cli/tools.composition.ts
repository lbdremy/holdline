// What holdline's program runs: the groups of its three tools, each wired in its composition, and
// the program's preflight, which asks git in the working directory whether it answers before a
// `check` or `prune` reads its base (src/cli/base.command.ts).
import { gitPresence } from "../adapters/system/git.js";
import { basePreflight } from "./base.command.js";
import { knip } from "./knip.composition.js";
import { oxlint } from "./oxlint.composition.js";
import { tsconfig } from "./tsconfig.composition.js";

/** The `oxlint`, `tsconfig` and `knip` groups, in the order help lists them. */
export const tools = [oxlint, tsconfig, knip];

/** The program's preflight, git read in the working directory, `hint` written after its refusal. */
export const preflight = (hint: string): ReturnType<typeof basePreflight> =>
  basePreflight(() => gitPresence(), hint);
