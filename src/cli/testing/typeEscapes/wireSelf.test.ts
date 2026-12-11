// `pnpm wire:type-escapes` on a scratch copy of holdline's whole code: what it raises there is what
// the maintainer will read after running it on holdline.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { runHoldline } from "../runHoldline.js";
import { ROOT } from "./samples.js";
import * as wiring from "./wireScratch.js";

const OXLINT = path.join(ROOT, "node_modules/.bin/oxlint");
const LINT = [
  "--type-aware",
  "--report-unused-disable-directives-severity=error",
  "-f",
  "json",
  ".",
];

/** What holdline's code is linted with beside it: `vitest.config.ts` brings Node's types to the
 *  files no tsconfig includes, as in holdline's checkout. */
const CODE = ["src", "package.json", "tsconfig.test.json", "vitest.config.ts"];

wiring.holdOwnFiles();

describe("ac-self-clean: a copy of holdline's code, wired and its raise committed", () => {
  test(
    "passes its check, with no entry for a sample and no directive naming a plugin's rule",
    () => {
      const repository = wiring.scratch();
      wiring.copyFromRoot(repository, CODE);
      repository.commit();
      expect(wiring.wireIn(repository.dir)).toMatchObject({ code: 0, stderr: "" });
      repository.commit();
      const { stdout } = spawnSync(OXLINT, LINT, { cwd: repository.dir, encoding: "utf8" });
      const check = runHoldline(["oxlint", "check", "--base", "HEAD"], {
        cwd: repository.dir,
        input: stdout,
      });
      expect(check).toMatchObject({ code: 0, stderr: "" });
      const entries = wiring.entriesIn(repository);
      const escapes = entries.filter((entry) => entry.rule.startsWith("type-escapes/"));
      expect(escapes.length).toBeGreaterThan(0);
      expect(entries.filter((entry) => entry.file.startsWith(`${wiring.SAMPLES}/`))).toStrictEqual(
        [],
      );
      // A directive is counted under the rules it names, in a kind of its own.
      expect(escapes.filter((entry) => entry.kind !== "diagnostic")).toStrictEqual([]);
    },
    wiring.SLOW_MS,
  );
});
