// What `pnpm release:cut` is asked to run: the cut, or with `--rehearse`, its only argument, the
// rehearsal, with the check lists of each. Nothing else, the environment included, changes a list.
import { Result } from "effect";
import { releaseChecks } from "./cut.js";
import type { Check } from "./cut.js";
import { openingChecks } from "./rehearsal.js";

/** The release to run. `checks` is the cut's own list, for both kinds. */
export type ReleaseCutRequest =
  | { readonly kind: "cut"; readonly checks: (version: string) => readonly Check[] }
  | {
      readonly kind: "rehearse";
      readonly checks: (version: string) => readonly Check[];
      readonly openingChecks: () => readonly Check[];
    };

const USAGE = "usage: pnpm release:cut [--rehearse]";

/** The request `args` make, or the usage line. */
export function releaseCutRequest(
  args: readonly string[],
): Result.Result<ReleaseCutRequest, string> {
  if (args.length === 0) {
    return Result.succeed({ kind: "cut", checks: releaseChecks });
  }
  if (args.length === 1 && args[0] === "--rehearse") {
    return Result.succeed({ kind: "rehearse", checks: releaseChecks, openingChecks });
  }
  return Result.fail(USAGE);
}

/** Every check `request` runs for `version`, in order. */
export function checksRun(request: ReleaseCutRequest, version: string): readonly Check[] {
  const cutChecks = request.checks(version);
  return request.kind === "rehearse" ? [...cutChecks, ...request.openingChecks()] : cutChecks;
}
