// `raise`'s `--reason <text>`, the same for every tool: the flag as each `raise` declares it, and
// the program's refusal of a reason with no text, decided in the preflight so that it reads as the
// command library's own refusals of an option do.
import { Schema } from "effect";

/** `raise`'s options. The text is read as given; the preflight refuses one with no text. */
export const RaiseFlags = Schema.Struct({
  reason: Schema.optionalKey(Schema.String).annotateKey({
    identifier: "text",
    description:
      "The reason given to every entry that the raise adds, in place of its default reason. An entry already in the baseline keeps its own reason. It cannot be empty",
  }),
});

/** What the program writes for a `--reason` with no text. */
export const EMPTY_REASON = "error: option '--reason <text>' needs a text";

/** Whether a call's decoded input gives a `--reason` with no text. */
export function emptyReason(input: Readonly<Record<string, unknown>>): boolean {
  const flags = input["flags"];
  if (typeof flags !== "object" || flags === null || !("reason" in flags)) {
    return false;
  }
  const { reason } = flags;
  return typeof reason === "string" && !/\S/u.test(reason);
}
