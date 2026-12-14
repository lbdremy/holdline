// `pnpm release:cut`: releases the opened version of holdline's repository with the maintainer's own
// git configuration, which signs the tag, and pushes it to `origin`, or rehearses that release, as
// releaseCutRequest reads the arguments. Every process inherits this one's environment, and each
// check's output streams to the maintainer.
import { fileURLToPath } from "node:url";
import { Result } from "effect";
import { holdline } from "../../contracts/holdline.js";
import { cut } from "./cut.js";
import type { CutOptions } from "./cut.js";
import { GENERATORS } from "./opening.js";
import { rehearse } from "./rehearsal.js";
import { releaseCutRequest, releaseRun } from "./releaseCutRequest.js";

const request = releaseCutRequest(process.argv.slice(2));

if (Result.isFailure(request)) {
  process.stderr.write(`${request.failure}\n`);
  process.exitCode = 1;
} else {
  const shared: Omit<CutOptions, "checks"> = {
    root: fileURLToPath(new URL("../../..", import.meta.url)),
    formats: holdline.formats.flatMap((format) => (format.kind === "written" ? [format] : [])),
    generators: GENERATORS,
    stdio: "inherit",
    output: {
      out: (line): void => {
        process.stdout.write(`${line}\n`);
      },
      err: (line): void => {
        process.stderr.write(`${line}\n`);
      },
    },
  };
  const run = releaseRun(request.success, shared);
  process.exitCode = run.kind === "rehearse" ? rehearse(run.options) : cut(run.options);
}
