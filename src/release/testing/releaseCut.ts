// `pnpm release:cut`: releases the opened version of holdline's repository with the maintainer's own
// git configuration, which signs the tag, and pushes it to `origin`. It takes no argument. Every
// process inherits this one's environment, and each check's output streams to the maintainer.
import { fileURLToPath } from "node:url";
import { holdline } from "../../contracts/holdline.js";
import { cut, releaseChecks } from "./cut.js";
import { GENERATORS } from "./opening.js";

if (process.argv.length > 2) {
  process.stderr.write("usage: pnpm release:cut\n");
  process.exitCode = 1;
} else {
  process.exitCode = cut({
    root: fileURLToPath(new URL("../../..", import.meta.url)),
    formats: holdline.formats.flatMap((format) => (format.kind === "written" ? [format] : [])),
    generators: GENERATORS,
    checks: releaseChecks,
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
