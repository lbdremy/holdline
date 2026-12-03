// The bounded spawn's environment: a child inherits the caller's, and an ending other than a
// normal exit is logged when BOUNDED_SPAWN_DIAG_LOG names a file.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { boundedOutput, SCRIPT_BOUND_MS } from "./boundedSpawn.js";

describe("boundedSpawn's environment", () => {
  const dirs: string[] = [];

  afterEach(() => {
    vi.unstubAllEnvs();
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  test("hands the child the caller's environment at the call", () => {
    vi.stubEnv("BOUNDED_SPAWN_PROBE", "inherited");
    expect(
      boundedOutput("sh", ["-c", 'printf %s "$BOUNDED_SPAWN_PROBE"'], { boundMs: SCRIPT_BOUND_MS }),
    ).toBe("inherited");
  });

  test("appends one JSON line naming the ending when BOUNDED_SPAWN_DIAG_LOG names a file", () => {
    const dir = mkdtempSync(join(tmpdir(), "bounded-spawn-"));
    dirs.push(dir);
    const log = join(dir, "endings.jsonl");
    vi.stubEnv("BOUNDED_SPAWN_DIAG_LOG", log);
    expect(() => boundedOutput("sleep", ["5"], { boundMs: 200 })).toThrow(/reached its bound/);
    const lines = readFileSync(log, "utf8").trimEnd().split("\n");
    expect(lines).toHaveLength(1);
    expect(lines.map((entry) => JSON.parse(entry))).toMatchObject([
      {
        ending: "bound",
        command: "sleep 5",
        testFile: expect.stringContaining("boundedSpawn.test.ts"),
      },
    ]);
  });
});
