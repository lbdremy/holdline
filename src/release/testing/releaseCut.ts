// `pnpm release:cut`: releases the opened version of holdline's repository with the maintainer's own
// git configuration, which signs the tag, and pushes it to `origin`. With `--rehearse`, its only
// argument, it rehearses that release and the next opening instead, and leaves the working tree as it
// was. Every process inherits this one's environment, and each check's output streams to the
// maintainer.
import { fileURLToPath } from "node:url";
import { holdline } from "../../contracts/holdline.js";
import { cut, releaseChecks } from "./cut.js";
import { GENERATORS } from "./opening.js";
import { rehearsalChecks, rehearse } from "./rehearsal.js";

const args = process.argv.slice(2);
const rehearsing = args.length === 1 && args[0] === "--rehearse";

if (args.length > 0 && !rehearsing) {
  process.stderr.write("usage: pnpm release:cut [--rehearse]\n");
  process.exitCode = 1;
} else {
  const release = rehearsing ? rehearse : cut;
  process.exitCode = release({
    root: fileURLToPath(new URL("../../..", import.meta.url)),
    formats: holdline.formats.flatMap((format) => (format.kind === "written" ? [format] : [])),
    generators: GENERATORS,
    checks: rehearsing ? rehearsalChecks : releaseChecks,
    stdio: "inherit",
    output: {
      out: (line): void => {
        process.stdout.write(`${line}\n`);
      },
      err: (line): void => {
        process.stderr.write(`${line}\n`);
      },
    },
  });
}
