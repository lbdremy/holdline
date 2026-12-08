// The base a check reads: an unresolved ref refused, a resolved one named with its commit and text.
import { describe, expect, test } from "vitest";
import { baseOf } from "./base.logic.js";

const COMMIT = "0123456789abcdef0123456789abcdef01234567";

describe("baseOf", () => {
  test("refuses a ref that names no commit, naming the ref", () => {
    expect(baseOf("origin/main", { kind: "unresolved" })).toStrictEqual({
      ok: false,
      refusal: {
        reason: "base-unresolved",
        message: "the base `origin/main` names no commit. Fetch it, or name another with --base.",
      },
    });
  });

  test("names the ref, the commit and the text of a baseline committed there", () => {
    expect(baseOf("HEAD", { kind: "text", commit: COMMIT, text: "{}\n" })).toStrictEqual({
      ok: true,
      base: { ref: "HEAD", commit: COMMIT },
      text: "{}\n",
    });
  });

  test("gives no text when the commit holds no baseline", () => {
    expect(baseOf("v1", { kind: "missing", commit: COMMIT })).toStrictEqual({
      ok: true,
      base: { ref: "v1", commit: COMMIT },
      text: null,
    });
  });
});
