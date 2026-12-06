// What the commands read on stdin: a tool's report, piped in (Oxlint's, or the configuration
// `tsc --showConfig` prints). A terminal is never read, so a call without a pipe is refused at once
// rather than waiting; anything else is read whole, as UTF-8. The command library's own stdin
// source would refuse both with its 64; the commands answer each with their own refusal and 2.
import process from "node:process";
import { Effect } from "effect";
import type { Stdin } from "../../core/baseline/index.js";

/** The whole text of stdin, decoded as UTF-8. A stream that fails is a defect. */
const readAll = (): Effect.Effect<string> =>
  Effect.callback<string>((resume) => {
    const { stdin } = process;
    const chunks: string[] = [];
    stdin.setEncoding("utf8");
    stdin.on("data", (chunk: string) => {
      chunks.push(chunk);
    });
    stdin.once("end", () => {
      resume(Effect.succeed(chunks.join("")));
    });
    stdin.once("error", (error) => {
      resume(Effect.die(error));
    });
  });

/** What the process's stdin holds: a terminal, or the text piped in. */
export const readStdin = (): Effect.Effect<Stdin> =>
  Effect.suspend(() =>
    process.stdin.isTTY
      ? Effect.succeed<Stdin>({ kind: "terminal" })
      : Effect.map(readAll(), (text): Stdin => ({ kind: "text", text })),
  );
