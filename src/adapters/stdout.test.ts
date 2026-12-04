// The closed-stdout listener on a stand-in stream, which reports the errors stdout would.
import { PassThrough } from "node:stream";
import { describe, expect, test } from "vitest";
import { endQuietlyOnClosedStdout } from "./system/stdout.js";

const failure = (code: string): Error => Object.assign(new Error(`write ${code}`), { code });

/** A stand-in stdout, listened to. */
function listened(): Readonly<PassThrough> {
  const stdout = new PassThrough();
  endQuietlyOnClosedStdout(stdout);
  return stdout;
}

describe("a closed stdout", () => {
  test("is absorbed on EPIPE, leaving the exit code as it is", () => {
    const stdout = listened();
    const before = process.exitCode;
    expect(() => stdout.emit("error", failure("EPIPE"))).not.toThrow();
    expect(process.exitCode).toBe(before);
  });

  test("passes any other error on", () => {
    const stdout = listened();
    const error = failure("EIO");
    expect(() => stdout.emit("error", error)).toThrow(error);
  });

  test("is listened to once, however often asked", () => {
    const stdout = listened();
    endQuietlyOnClosedStdout(stdout);
    expect(stdout.listenerCount("error")).toBe(1);
  });
});
