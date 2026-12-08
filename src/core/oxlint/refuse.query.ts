// A call the command line refuses before a use case runs, because git does not answer where the
// call needs git (`no-git`): its answer, with no failure listed; nothing is read or written.
import { Effect } from "effect";
import { refused } from "./answer.logic.js";
import type { OxlintCommand, Refusal } from "./answer.logic.js";
import type { Decision } from "./baseline.reader.js";

/** Decides `command` refused with `refusal` before its use case runs. */
export const refuse = (command: OxlintCommand, refusal: Refusal): Effect.Effect<Decision> =>
  Effect.succeed(refused(command, refusal));
