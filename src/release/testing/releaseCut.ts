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
import { releaseCutRequest } from "./releaseCutRequest.js";

const request = releaseCutRequest(process.argv.slice(2));

if (Result.isFailure(request)) {
  process.stderr.write(`${request.failure}\n`);
  process.exitCode = 1;
} else {
  const asked = request.success;
  const common: CutOptions = {
    root: fileURLToPath(new URL("../../..", import.meta.url)),
    formats: holdline.formats.flatMap((format) => (format.kind === "written" ? [format] : [])),
    generators: GENERATORS,
    checks: asked.checks,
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
  process.exitCode =
    asked.kind === "rehearse"
      ? rehearse({ ...common, openingChecks: asked.openingChecks })
      : cut(common);
}
