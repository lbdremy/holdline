// The versions of the release cycle: the opened one, which package.json names between two releases,
// and the released ones, which the repository's `v<X.Y.Z>` tags name.
import { readFileSync } from "node:fs";
import path from "node:path";
import { Result, Schema } from "effect";
import { compareStamps, isStamp } from "../../contracts/stamp.js";
import { git } from "./run.js";
import type { RunOptions } from "./run.js";

type Env = RunOptions["env"];

/** A released version: its tag, and the commit the tag names. */
export interface ReleasedTag {
  readonly tag: string;
  readonly version: string;
  readonly commit: string;
}

const decodePackage = Schema.decodeUnknownResult(
  Schema.fromJsonString(
    Schema.Struct({ version: Schema.String.check(Schema.makeFilter((text) => isStamp(text))) }),
  ),
);

/** The version `package.json` at `root` names, an X.Y.Z, or why there is none. */
export function readVersion(root: string): Result.Result<string, string> {
  const text = readFileSync(path.join(root, "package.json"), "utf8");
  return Result.mapBoth(decodePackage(text), {
    onSuccess: ({ version }) => version,
    onFailure: (error) => `package.json: no X.Y.Z version. ${String(error)}`,
  });
}

/** Every tag named `v<X.Y.Z>` of the repository at `root`, an annotated one peeled to its commit. */
export function releasedTags(
  root: string,
  env?: Env,
): Result.Result<readonly ReleasedTag[], string> {
  const format = "%(refname:strip=2)%00%(objectname)%00%(*objectname)";
  const { code, stdout, stderr } = git(
    root,
    ["for-each-ref", `--format=${format}`, "refs/tags/v*"],
    env,
  );
  if (code !== 0) {
    return Result.fail(`git cannot list the tags: ${stderr.trim()}`);
  }
  return Result.succeed(
    stdout.split("\n").flatMap((line): ReleasedTag[] => {
      const [tag = "", object = "", peeled = ""] = line.split("\0");
      const version = tag.slice(1);
      return isStamp(version) ? [{ tag, version, commit: peeled === "" ? object : peeled }] : [];
    }),
  );
}

/** The highest version `tags` release, or `undefined` when they release none. */
export function highestReleased(tags: readonly ReleasedTag[]): string | undefined {
  let highest: string | undefined;
  for (const { version } of tags) {
    if (highest === undefined || compareStamps(version, highest) > 0) {
      highest = version;
    }
  }
  return highest;
}

/** The minor after `version`: X.(Y+1).0. */
export function nextMinor(version: string): string {
  const [major = 0, minor = 0] = version.split(".").map(Number);
  return `${major}.${minor + 1}.0`;
}

/** Why `version` cannot be the opened one on the commit `head`: its tag names another commit.
 *  `null` when it can, as it is on the very commit that releases it. */
export function releasedVersionRefusal({
  version,
  tags,
  head,
}: {
  readonly version: string;
  readonly tags: readonly ReleasedTag[];
  readonly head: string;
}): string | null {
  const released = tags.find((tag) => tag.version === version);
  if (released === undefined || released.commit === head) {
    return null;
  }
  return `package.json names ${version}, released as ${released.tag}: open the next version with \`pnpm release:open ${nextMinor(version)}\``;
}

/** The commit HEAD names in the repository at `root`, or why git gives none. */
export function headCommit(root: string, env?: Env): Result.Result<string, string> {
  const { code, stdout, stderr } = git(root, ["rev-parse", "HEAD"], env);
  return code === 0
    ? Result.succeed(stdout.trim())
    : Result.fail(`git cannot read HEAD: ${stderr.trim()}`);
}

/** The text of `file`, a path from `root`, as `ref` holds it, or `undefined` when it holds none. */
export function fileAt(root: string, ref: string, file: string): string | undefined {
  const { code, stdout } = git(root, ["show", `${ref}:${file}`]);
  return code === 0 ? stdout : undefined;
}
