// The check lists of `pnpm release:cut`, listed and never run: the real checks run this suite.
import { Result } from "effect";
import { afterEach, describe, expect, test, vi } from "vitest";
import { releaseChecks } from "./cut.js";
import { openingChecks } from "./rehearsal.js";
import { checksRun, releaseCutRequest } from "./releaseCutRequest.js";
import type { ReleaseCutRequest } from "./releaseCutRequest.js";

afterEach(() => {
  vi.unstubAllEnvs();
});

/** The request of `args`, which are not refused. */
function requested(args: readonly string[]): ReleaseCutRequest {
  return Result.getOrThrow(releaseCutRequest(args));
}

describe("releaseCutRequest", () => {
  test("rehearses the cut's release checks, then typecheck and test", () => {
    const request = requested(["--rehearse"]);
    const listed = checksRun(request, "0.3.0");

    expect(request.kind).toBe("rehearse");
    expect(request.checks).toBe(releaseChecks);
    expect(listed).toStrictEqual([...releaseChecks("0.3.0"), ...openingChecks()]);
    expect(listed[0]).toStrictEqual({
      label: "preflight v0.3.0",
      command: "bash",
      args: ["scripts/release/preflight.sh", "v0.3.0"],
    });
  });

  test("lists the same checks with and without CI set", () => {
    const listed = (): unknown => checksRun(requested(["--rehearse"]), "0.3.0");

    vi.stubEnv("CI", "true");
    const withCi = listed();
    vi.unstubAllEnvs();
    // CI's own runner sets the variable, so empty it too.
    vi.stubEnv("CI", "");
    const withoutCi = listed();

    expect(withCi).toStrictEqual(withoutCi);
  });

  test("cuts with the release checks alone when given no argument", () => {
    const request = requested([]);

    expect(request.kind).toBe("cut");
    expect(request.checks).toBe(releaseChecks);
    expect(checksRun(request, "0.3.0")).toStrictEqual(releaseChecks("0.3.0"));
  });

  test.each([
    [["--rehearse", "--fast"]],
    [["--skip-audit"]],
    [["--rehearse", "--rehearse"]],
    [["rehearse"]],
  ])("refuses %j with the usage line", (args) => {
    expect(releaseCutRequest(args)).toStrictEqual(
      Result.fail("usage: pnpm release:cut [--rehearse]"),
    );
  });
});
