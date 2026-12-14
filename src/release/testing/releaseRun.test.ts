// `pnpm release:cut --rehearse` as releaseCut.ts builds it, its checks replaced by fakes that record
// their names, run with and without CI set: the environment changes no check.
import { readFileSync } from "node:fs";
import path from "node:path";
import { Result } from "effect";
import { afterEach, describe, expect, test, vi } from "vitest";
import { cut, releaseChecks } from "./cut.js";
import type { Check } from "./cut.js";
import { openingChecks, rehearse } from "./rehearsal.js";
import { releaseCutRequest, releaseRun } from "./releaseCutRequest.js";
import type { ReleaseCutRequest } from "./releaseCutRequest.js";
import { FAKE_GENERATORS, READY_FORMATS, fakeCheck, scratchCut } from "./scratchRelease.js";

const made: ReturnType<typeof scratchCut>[] = [];

afterEach(() => {
  vi.unstubAllEnvs();
  for (const scratch of made.splice(0)) {
    scratch.remove();
  }
});

/** Each of `checks`, as a fake of its name that appends the name to `record`. */
const recording = (checks: readonly Check[], record: string): readonly Check[] =>
  checks.map(({ label }) =>
    fakeCheck(
      label,
      `require("node:fs").appendFileSync(${JSON.stringify(record)}, ${JSON.stringify(`${label}\n`)});`,
    ),
  );

/** `request` with every check recording its name into `record`. */
function recorded(request: ReleaseCutRequest, record: string): ReleaseCutRequest {
  const checks = (version: string): readonly Check[] => recording(request.checks(version), record);
  return request.kind === "rehearse"
    ? { ...request, checks, openingChecks: () => recording(request.openingChecks(), record) }
    : { ...request, checks };
}

/** The names the rehearsal of `--rehearse` runs, in order, in a scratch repository, and its exit. */
function rehearsalRun(): { readonly code: number; readonly ran: string } {
  const scratch = scratchCut();
  made.push(scratch);
  const record = path.join(scratch.folder, "ran.txt");
  const request = recorded(Result.getOrThrow(releaseCutRequest(["--rehearse"])), record);
  const run = releaseRun(request, {
    root: scratch.root,
    env: scratch.env,
    formats: READY_FORMATS,
    generators: FAKE_GENERATORS,
    stdio: "pipe",
    output: { out: (): void => undefined, err: (): void => undefined },
  });
  const code = run.kind === "rehearse" ? rehearse(run.options) : cut(run.options);
  return { code, ran: readFileSync(record, "utf8") };
}

describe("pnpm release:cut --rehearse, as releaseCut.ts builds it", () => {
  test("runs the cut's release checks, then the opening checks, with and without CI set", () => {
    const expected = [...releaseChecks("0.2.0"), ...openingChecks()]
      .map(({ label }) => `${label}\n`)
      .join("");
    vi.stubEnv("CI", "true");
    const withCi = rehearsalRun();
    // CI's own runner sets the variable, so empty it too.
    vi.stubEnv("CI", "");
    const withoutCi = rehearsalRun();
    expect({ withCi, withoutCi }).toStrictEqual({
      withCi: { code: 0, ran: expected },
      withoutCi: { code: 0, ran: expected },
    });
  });
});
