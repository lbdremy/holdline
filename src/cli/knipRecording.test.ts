// The installed Knip's reporter input, recorded: the recorder of knipFixture.ts, loaded by path, on
// the fixture project, equals the recording committed under src/contracts/testing/. The recording is
// what the reporter's tests decode; a Knip upgrade that changes it fails here first.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import { KNIP_ACCEPTS } from "../contracts/knipReporterInput.js";
import {
  KNIP_FIXTURE,
  RECORDED_KNIP,
  RECORDER,
  recordedInput,
  writeFiles,
} from "./testing/knipFixture.js";

const ROOT = path.join(import.meta.dirname, "../..");
const KNIP = path.join(ROOT, "node_modules/.bin/knip");

/** The installed Knip's version, from its package.json. */
function installedKnip(): string {
  const manifest: unknown = JSON.parse(
    readFileSync(path.join(ROOT, "node_modules/knip/package.json"), "utf8"),
  );
  const version: unknown =
    typeof manifest === "object" && manifest !== null ? Reflect.get(manifest, "version") : null;
  return typeof version === "string" ? version : "";
}

describe("the installed Knip's reporter input", () => {
  // Real, since Knip's working folder is the real path and the recorder replaces it by `<cwd>`.
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-knip-recording-")));

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  test("is recorded for the installed release, the one KNIP_ACCEPTS names", () => {
    expect(RECORDED_KNIP).toBe(installedKnip());
    expect(KNIP_ACCEPTS).toBe(`Knip ${RECORDED_KNIP}`);
  });

  test("recorded on the fixture, equals the committed recording", () => {
    writeFiles(dir, { ...KNIP_FIXTURE, "recorder.mjs": RECORDER });
    const output = path.join(dir, "input.json");
    const { status, stdout, stderr } = spawnSync(
      KNIP,
      ["--no-exit-code", "--reporter", "./recorder.mjs", "--output-file", output],
      { cwd: dir, encoding: "utf8" },
    );
    expect({ status, stdout, stderr }).toStrictEqual({ status: 0, stdout: "", stderr: "" });
    const recorded: unknown = JSON.parse(readFileSync(output, "utf8"));
    expect(recorded).toStrictEqual(recordedInput());
  });
});
