// `pnpm release:open <X.Y.Z>`: opens that version in holdline's repository, restamping its
// unreleased formats, and commits nothing. It takes one argument and reads no environment.
import { fileURLToPath } from "node:url";
import { holdline } from "../../contracts/holdline.js";
import { GENERATORS, openVersion } from "./opening.js";

const [version, ...extra] = process.argv.slice(2);

if (version === undefined || extra.length > 0) {
  process.stderr.write("usage: pnpm release:open <X.Y.Z>\n");
  process.exitCode = 1;
} else {
  process.exitCode = openVersion(
    {
      root: fileURLToPath(new URL("../../..", import.meta.url)),
      version,
      formats: holdline.formats.flatMap((format) => (format.kind === "written" ? [format] : [])),
      generators: GENERATORS,
    },
    {
      out: (line): void => {
        process.stdout.write(`${line}\n`);
      },
      err: (line): void => {
        process.stderr.write(`${line}\n`);
      },
    },
  );
}
