import { Result } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { fixtureRepository, hashOf } from "../../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../../adapters/testing/fixtureRepository.js";
import { run } from "./run.js";
import {
  fileAt,
  headCommit,
  highestReleased,
  nextMinor,
  readVersion,
  releasedTags,
  releasedVersionRefusal,
} from "./versions.js";

/** `package.json`'s text, naming `version`. */
const packageJson = (version: string): string => `${JSON.stringify({ name: "x", version })}\n`;

/** Tags HEAD of the repository at `cwd`, never signed, whatever the machine's configuration says. */
function tagHead(cwd: string, name: string, kind: "annotated" | "lightweight"): void {
  const annotation = kind === "annotated" ? ["--annotate", "--message", name] : [];
  const identity = ["-c", "user.name=holdline", "-c", "user.email=holdline@example.invalid"];
  const { code, stderr } = run("git", [...identity, "tag", "--no-sign", ...annotation, name], {
    cwd,
  });
  if (code !== 0) {
    throw new Error(stderr);
  }
}

/** What the §5.1 rule says of the repository at `root`, on its HEAD. */
function refusalAt(root: string): string | null {
  return releasedVersionRefusal({
    version: Result.getOrThrow(readVersion(root)),
    tags: Result.getOrThrow(releasedTags(root)),
    head: Result.getOrThrow(headCommit(root)),
  });
}

const REFUSAL =
  "package.json names 0.1.0, released as v0.1.0: open the next version with `pnpm release:open 0.2.0`";

describe.each(["annotated", "lightweight"] as const)("a version released by an %s tag", (kind) => {
  let repository: FixtureRepository;
  let released = "";

  beforeAll(() => {
    repository = fixtureRepository();
    repository.write({ "package.json": packageJson("0.1.0") });
    repository.commit();
    tagHead(repository.dir, "v0.1.0", kind);
    released = hashOf(repository.dir);
  });

  afterAll(() => {
    repository.remove();
  });

  test("is listed with the commit the tag names, and no other tag is", () => {
    tagHead(repository.dir, "v0.2", kind);
    tagHead(repository.dir, "version", kind);
    tagHead(repository.dir, "v0.0.9-rc", kind);
    expect(Result.getOrThrow(releasedTags(repository.dir))).toStrictEqual([
      { tag: "v0.1.0", version: "0.1.0", commit: released },
    ]);
  });

  test("passes on the tagged commit itself", () => {
    expect(refusalAt(repository.dir)).toBeNull();
  });

  test("is refused on a later commit, naming the tag and the opening, until another is named", () => {
    repository.write({ "later.txt": "later\n" });
    repository.commit();
    expect(refusalAt(repository.dir)).toBe(REFUSAL);

    repository.write({ "package.json": packageJson("0.2.0") });
    repository.commit();
    expect(refusalAt(repository.dir)).toBeNull();
    expect(fileAt(repository.dir, "v0.1.0", "package.json")).toBe(packageJson("0.1.0"));
    expect(fileAt(repository.dir, "v0.1.0", "later.txt")).toBeUndefined();
  });
});

describe("the version package.json names", () => {
  let repository: FixtureRepository;

  beforeAll(() => {
    repository = fixtureRepository();
  });

  afterAll(() => {
    repository.remove();
  });

  test("is given when it is X.Y.Z", () => {
    repository.write({ "package.json": packageJson("10.2.0") });
    expect(Result.getOrThrow(readVersion(repository.dir))).toBe("10.2.0");
  });

  test.each([
    ["no version", "{}\n"],
    ["a version of two parts", packageJson("0.2")],
    ["a version with a v", packageJson("v0.2.0")],
    ["text that is not JSON", "{oops"],
  ])("is refused with %s, naming package.json", (_case, text) => {
    repository.write({ "package.json": text });
    const refusal = Result.getOrThrow(Result.flip(readVersion(repository.dir)));
    expect(refusal).toMatch(/^package\.json: /u);
  });
});

describe("the released versions", () => {
  const tagged = (version: string): { tag: string; version: string; commit: string } => ({
    tag: `v${version}`,
    version,
    commit: "0",
  });

  test("give the highest by X.Y.Z precedence, and none when there is none", () => {
    const tags = ["0.9.0", "0.10.0", "0.2.1"].map((version) => tagged(version));
    expect(highestReleased(tags)).toBe("0.10.0");
    expect(highestReleased([])).toBeUndefined();
  });

  test.each([
    ["0.1.0", "0.2.0"],
    ["0.9.3", "0.10.0"],
    ["1.0.0", "1.1.0"],
  ])("have %s followed by the minor %s", (version, next) => {
    expect(nextMinor(version)).toBe(next);
  });
});
