// The report file adapter on a real file system: a path with nothing at it, a folder, a file.
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Effect } from "effect";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { ReportFile } from "../../core/knip/index.js";
import { readReportFile } from "./reportFile.js";

let dir = "";

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "holdline-report-file-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const read = (file: string): ReportFile => Effect.runSync(readReportFile(file, dir));

describe("readReportFile", () => {
  test("answers missing for a path with nothing at it", () => {
    expect(read("reports/knip-default.json")).toStrictEqual({ kind: "missing" });
  });

  test("answers unreadable for a folder, with the system's message", () => {
    mkdirSync(path.join(dir, "reports"));
    const answered = read("reports");
    expect(answered.kind).toBe("unreadable");
    expect(JSON.stringify(answered)).toContain("EISDIR");
  });

  // Root reads any file, so this holds only for another user.
  test.skipIf(process.getuid?.() === 0)("answers unreadable for a file it may not read", () => {
    writeFileSync(path.join(dir, "locked.json"), "{}");
    chmodSync(path.join(dir, "locked.json"), 0o000);
    const answered = read("locked.json");
    expect(answered.kind).toBe("unreadable");
    expect(JSON.stringify(answered)).toContain("EACCES");
  });

  test("answers the text of a file, by its path from the folder or absolute, as UTF-8", () => {
    mkdirSync(path.join(dir, "reports"));
    writeFileSync(path.join(dir, "reports/knip.json"), '{"name":"Teal é"}\n');
    expect(read("reports/knip.json")).toStrictEqual({ kind: "text", text: '{"name":"Teal é"}\n' });
    expect(read(path.join(dir, "reports/knip.json"))).toStrictEqual({
      kind: "text",
      text: '{"name":"Teal é"}\n',
    });
  });
});
