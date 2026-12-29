// What holdline prints when the text it was given holds characters that a terminal acts on: a child
// process on src/cli/main.ts, its exit code, stdout and stderr the real ones.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const MAIN = fileURLToPath(new URL("main.ts", import.meta.url));

/** How long one call may run: a tsx start takes about half a second. */
const CALL_TIMEOUT_MS = 30_000;

/** What a call of holdline ended with. `code` is `null` when a signal ended it. */
interface Ran {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** Runs holdline from source with `args`, Node given `nodeArgs` first. */
function runHoldline(nodeArgs: readonly string[], args: readonly string[]): Ran {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [...nodeArgs, "--import", "tsx", MAIN, ...args],
    { cwd: ROOT, encoding: "utf8", timeout: CALL_TIMEOUT_MS },
  );
  return { code: status, stdout, stderr };
}

describe("text with characters that a terminal acts on", () => {
  test("is written without them in a refusal", () => {
    const ran = runHoldline([], ["oops\u001B[2K\u202E"]);
    expect(ran.code).toBe(64);
    expect(ran.stderr).toContain("unknown command 'oops[2K'");
  });

  test("is written without them in the report of a crash", () => {
    // Only the package's reading of whether stdout is a terminal throws: tsx reads it too, before.
    // The pattern does not match its own text, which Node puts in the stack with the module's URL.
    const crash = `Object.defineProperty(process.stdout, "isTTY", {
      get() {
        if (/process-io[.]js/.test(new Error("asked").stack)) {
          throw new Error("broken\\u001B[2K\\u202E");
        }
        return false;
      },
    });`;
    const ran = runHoldline(
      ["--import", `data:text/javascript,${encodeURIComponent(crash)}`],
      ["--version"],
    );
    expect(ran).toStrictEqual({ code: 70, stdout: "", stderr: "defect: broken[2K\n" });
  });
});
