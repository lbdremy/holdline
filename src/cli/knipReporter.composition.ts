// The package export `@lbdremy/holdline/knip-reporter`: the entry Knip loads by its name
// (`knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter`) and calls with its reporter input,
// wired as main.ts wires the bin. It prints one `knip-report` through the `write` function Knip
// passes, so `--output-file` sends it to the file; when a field Knip hands it moved, it names the
// field on stderr and prints no report. It never writes on stdout itself.
import { writeStderr } from "../adapters/system/stdout.js";
import { reporterOutput } from "../core/knip/index.js";

/** Knip's reporter: what Knip hands it, `options`, is decoded, never trusted. */
export default async function knipReporter(options: unknown): Promise<void> {
  const output = reporterOutput(options);
  if (!output.ok) {
    await writeStderr(`${output.message}\n`);
    return;
  }
  // The decode checked `write` is a function; read again here, it needs no cast.
  const write: unknown =
    typeof options === "object" && options !== null ? Reflect.get(options, "write") : undefined;
  if (typeof write === "function") {
    Reflect.apply(write, undefined, [output.text]);
  }
}
