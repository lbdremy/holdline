// The base a `check` or `prune` of every tool reads, decided before its use case runs. The
// program's preflight asks git whether it answers in the working directory: where it does,
// `--base <ref>` is required, and a call without it is refused with 64 and the text the command
// library writes for a required option; where it does not, `check` without `--base` compares with
// no base, and a `check` that names one, or any `prune`, which reads the baselines committed at the
// base and at HEAD, is refused with `no-git`. Each command's run then turns the preflight's answer
// and its `--base` into the base its use case reads, or the refusal it answers instead. `raise`
// takes no `--base`: it reads only HEAD's baseline, and is refused `no-git` where git does not
// answer.
import { Effect } from "effect";
import { PreflightRefused } from "../commands/contract/index.js";
import type { PreflightCall } from "../commands/contract/index.js";
import type { CheckBase, GitPresence, NoGit } from "../core/baseline/index.js";
import { NO_GIT_TEXT } from "./lines.contract.js";
import { EMPTY_REASON, emptyReason } from "./reason.contract.js";

/** The commands that read a base, each of every tool. */
const BASED: ReadonlySet<string> = new Set(["check", "prune"]);

/** The program's exit for a call it refuses. */
const REFUSED = 64;

/** What the command library writes for a required option the call does not give. */
const REQUIRED = "error: required option '--base <ref>' not specified";

/** The program's preflight: a `raise` whose `--reason` has no text is refused with 64; then
 *  whether git answers in the working directory, read through `git`; where it does, a `check` or
 *  `prune` that gives no `--base` is refused with 64. `hint` is written after each text as after
 *  every refusal of the program, but not under `--json`. */
export const basePreflight =
  (git: () => Effect.Effect<GitPresence>, hint: string) =>
  (call: PreflightCall): Effect.Effect<GitPresence, PreflightRefused> => {
    const json = call.options["json"] === true;
    if (call.words.at(-1) === "raise" && emptyReason(call.input)) {
      return Effect.fail(
        new PreflightRefused({
          source: "flags",
          path: ["--reason"],
          expected: "a text",
          text: json ? EMPTY_REASON : `${EMPTY_REASON}\n${hint}`,
          exit: REFUSED,
        }),
      );
    }
    return Effect.flatMap(git(), (presence) => {
      const based = BASED.has(call.words.at(-1) ?? "");
      if (presence.kind === "absent" || !based || call.options["base"] === true) {
        return Effect.succeed(presence);
      }
      return Effect.fail(
        new PreflightRefused({
          source: "flags",
          path: ["--base"],
          expected: "a value",
          text: json ? REQUIRED : `${REQUIRED}\n${hint}`,
          exit: REFUSED,
        }),
      );
    });
  };

/** The refusal of a command that needs git where git does not answer. */
interface NoGitRefusal {
  readonly reason: "no-git";
  readonly message: string;
}

/** The base a command reads, or the refusal it answers instead of running its use case. */
type Based<B> =
  | { readonly ok: true; readonly base: B }
  | { readonly ok: false; readonly refusal: NoGitRefusal };

/** The refusal of `--base <ref>` where git does not answer, for `cause`. */
const refusedRef = (ref: string, cause: NoGit): Based<never> => ({
  ok: false,
  refusal: { reason: "no-git", message: `--base \`${ref}\`: ${NO_GIT_TEXT[cause]}` },
});

/** The ref of a call where git answers (or no preflight said otherwise). The preflight refuses
 *  such a call without `--base`, so none reaching a run is a defect of the program. */
const refOf = <B>(ref: string | undefined, base: (ref: string) => B): Effect.Effect<Based<B>> =>
  ref === undefined
    ? Effect.die(
        new Error(
          "--base is required where git answers, and the preflight let a call without it through",
        ),
      )
    : Effect.succeed({ ok: true, base: base(ref) });

/** The base `check` compares with, from what the preflight answered (`git`) and the call's
 *  `--base` (`ref`): the ref; none, and why, without git and without `--base`; or the refusal
 *  `no-git` of a `--base` named where git does not answer. */
export function checkBase(
  git: GitPresence | undefined,
  ref?: string,
): Effect.Effect<Based<CheckBase>> {
  if (git?.kind !== "absent") {
    return refOf<CheckBase>(ref, (named) => named);
  }
  return Effect.succeed(
    ref === undefined ? { ok: true, base: { none: git.cause } } : refusedRef(ref, git.cause),
  );
}

/** Whether a command that reads only the baseline committed at HEAD (`raise`, which takes no
 *  `--base`) may run, from what the preflight answered (`git`): it may where git answers (or no
 *  preflight said otherwise), and is refused `no-git` where git does not. */
export function headBase(git?: GitPresence): Based<null> {
  return git?.kind === "absent"
    ? {
        ok: false,
        refusal: {
          reason: "no-git",
          message: `\`raise\` reads the baseline committed at HEAD: ${NO_GIT_TEXT[git.cause]}`,
        },
      }
    : { ok: true, base: null };
}

/** The base `prune` starts from, from what the preflight answered (`git`) and the call's `--base`
 *  (`ref`): the ref, or the refusal `no-git` where git does not answer, `--base` given or not, for
 *  `prune` reads the baselines committed at the base and at HEAD. */
export function pruneBase(
  git: GitPresence | undefined,
  ref?: string,
): Effect.Effect<Based<string>> {
  if (git?.kind !== "absent") {
    return refOf(ref, (named) => named);
  }
  if (ref !== undefined) {
    return Effect.succeed(refusedRef(ref, git.cause));
  }
  return Effect.succeed({
    ok: false,
    refusal: {
      reason: "no-git",
      message: `\`prune\` reads the baselines committed at the base and at HEAD: ${NO_GIT_TEXT[git.cause]}`,
    },
  });
}
