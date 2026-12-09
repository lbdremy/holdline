// git's files in a fixture repository: tracked and untracked unignored, each once, relative to the
// folder asked; the failure outside a repository; the baseline as a commit holds it; and whether
// git answers at all.
import { mkdtempSync, readFileSync, renameSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Effect } from "effect";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { baselineAt, gitFiles, gitPresence, renamesSince } from "./git.js";
import { fixtureRepository, git } from "../testing/fixtureRepository.js";
import type { FixtureRepository } from "../testing/fixtureRepository.js";

let repository: FixtureRepository;

beforeEach(() => {
  repository = fixtureRepository();
});

afterEach(() => {
  repository.remove();
});

describe("gitFiles", () => {
  test("lists the tracked files and the untracked ones git does not ignore", () => {
    repository.write({ ".gitignore": "*.log\n", "src/tracked.ts": "", "README.md": "" });
    repository.commit();
    repository.write({ "src/untracked.ts": "", "debug.log": "" });
    const listing = Effect.runSync(gitFiles(repository.dir));
    expect(listing).toMatchObject({ ok: true });
    expect(listing).toHaveProperty(
      "files",
      expect.arrayContaining([".gitignore", "README.md", "src/tracked.ts", "src/untracked.ts"]),
    );
    expect(listing).toHaveProperty("files.length", 4);
  });

  test("lists a tracked file with a change once", () => {
    repository.write({ "a.ts": "1" });
    repository.commit();
    repository.write({ "a.ts": "2" });
    git(repository.dir, ["add", "a.ts"]);
    repository.write({ "a.ts": "3" });
    expect(Effect.runSync(gitFiles(repository.dir))).toStrictEqual({ ok: true, files: ["a.ts"] });
  });

  test("lists the files of a subfolder relative to it", () => {
    repository.write({ "packages/app/src/a.ts": "", "other.ts": "" });
    repository.commit();
    expect(Effect.runSync(gitFiles(path.join(repository.dir, "packages/app")))).toStrictEqual({
      ok: true,
      files: ["src/a.ts"],
    });
  });

  test("lists a name with a space or a newline as it is", () => {
    repository.write({ "a b.ts": "", "c\nd.ts": "" });
    repository.commit();
    expect(Effect.runSync(gitFiles(repository.dir))).toHaveProperty(
      "files",
      expect.arrayContaining(["a b.ts", "c\nd.ts"]),
    );
  });

  // git's message is in the machine's language: only its presence is checked.
  test("answers why outside a repository", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "holdline-no-repository-"));
    const listing = Effect.runSync(gitFiles(dir));
    rmSync(dir, { recursive: true, force: true });
    expect(listing).toMatchObject({ ok: false });
    expect(listing).toHaveProperty("message", expect.stringMatching(/\S/u));
  });

  test("answers why when it cannot run in the folder", () => {
    const listing = Effect.runSync(gitFiles(path.join(repository.dir, "missing")));
    expect(listing).toMatchObject({ ok: false });
    expect(listing).toHaveProperty("message", expect.stringMatching(/\S/u));
  });

  test("lists the files in order", () => {
    repository.write({ "b.ts": "", "a.ts": "" });
    repository.commit();
    repository.write({ "c.ts": "", "0.ts": "" });
    expect(Effect.runSync(gitFiles(repository.dir))).toStrictEqual({
      ok: true,
      files: ["0.ts", "a.ts", "b.ts", "c.ts"],
    });
  });
});

describe("baselineAt", () => {
  const BASELINE = "oxlint-baseline.json";
  const at = (ref: string, folder = "."): unknown =>
    Effect.runSync(baselineAt(ref, BASELINE, path.join(repository.dir, folder)));
  const hashOf = (ref: string): string => git(repository.dir, ["rev-parse", ref]).trim();

  test("reads the file as the commit holds it, never the working copy", () => {
    repository.write({ [BASELINE]: "first\n" });
    repository.commit();
    git(repository.dir, ["branch", "first"]);
    const first = hashOf("first");
    repository.write({ [BASELINE]: "second\n" });
    repository.commit();
    repository.write({ [BASELINE]: "working copy\n" });
    expect(at("HEAD")).toStrictEqual({ kind: "text", commit: hashOf("HEAD"), text: "second\n" });
    expect(at("first")).toStrictEqual({ kind: "text", commit: first, text: "first\n" });
    expect(at("HEAD~1")).toStrictEqual({ kind: "text", commit: first, text: "first\n" });
  });

  test("names the full commit its ref resolves to, 40 hexadecimal characters", () => {
    repository.write({ [BASELINE]: "text\n" });
    repository.commit();
    expect(at("HEAD")).toHaveProperty("commit", expect.stringMatching(/^[0-9a-f]{40}$/u));
    expect(at("main")).toHaveProperty("commit", hashOf("HEAD"));
  });

  test("says missing at a commit without it, naming the commit", () => {
    repository.commit();
    repository.write({ [BASELINE]: "not committed\n" });
    expect(at("HEAD")).toStrictEqual({ kind: "missing", commit: hashOf("HEAD") });
  });

  test.each(["no-such-ref", "--all", "--output=written", "-h", "", "HEAD:oxlint-baseline.json"])(
    "says unresolved for %j",
    (ref) => {
      repository.write({ [BASELINE]: "text\n" });
      repository.commit();
      expect(at(ref)).toStrictEqual({ kind: "unresolved" });
    },
  );

  test("says unresolved for HEAD before the first commit", () => {
    expect(at("HEAD")).toStrictEqual({ kind: "unresolved" });
  });

  test("reads the baseline of the folder asked, not the repository's root", () => {
    repository.write({ [BASELINE]: "root\n", [`packages/app/${BASELINE}`]: "app\n" });
    repository.commit();
    expect(at("HEAD", "packages/app")).toStrictEqual({
      kind: "text",
      commit: hashOf("HEAD"),
      text: "app\n",
    });
  });
});

describe("renamesSince", () => {
  const since = (commit: string, folder = "."): unknown =>
    Effect.runSync(renamesSince(commit, path.join(repository.dir, folder)));
  const head = (): string => git(repository.dir, ["rev-parse", "HEAD"]).trim();
  const BODY = "a line of text long enough to be recognised as the same file\n".repeat(5);

  test("lists a staged rename, with the old path and the new one", () => {
    repository.write({ "src/read.ts": BODY });
    repository.commit();
    git(repository.dir, ["mv", "src/read.ts", "src/load.ts"]);
    expect(since(head())).toStrictEqual({
      ok: true,
      renames: [{ from: "src/read.ts", to: "src/load.ts" }],
    });
  });

  test("lists a rename that is committed", () => {
    repository.write({ "a.ts": BODY });
    repository.commit();
    const base = head();
    git(repository.dir, ["mv", "a.ts", "b.ts"]);
    repository.commit("move");
    expect(since(base)).toStrictEqual({ ok: true, renames: [{ from: "a.ts", to: "b.ts" }] });
    expect(since(head())).toStrictEqual({ ok: true, renames: [] });
  });

  test("does not list a move git has not been told of", () => {
    repository.write({ "a.ts": BODY });
    repository.commit();
    renameSync(path.join(repository.dir, "a.ts"), path.join(repository.dir, "b.ts"));
    expect(since(head())).toStrictEqual({ ok: true, renames: [] });
  });

  test("does not list a file that changed too much to be the same", () => {
    repository.write({ "a.ts": BODY });
    repository.commit();
    git(repository.dir, ["mv", "a.ts", "b.ts"]);
    repository.write({ "b.ts": "nothing like it\n".repeat(9) });
    git(repository.dir, ["add", "b.ts"]);
    expect(since(head())).toStrictEqual({ ok: true, renames: [] });
  });

  test("reads paths relative to the folder asked", () => {
    repository.write({ "packages/app/src/a.ts": BODY, "other.ts": "x\n" });
    repository.commit();
    git(repository.dir, ["mv", "packages/app/src/a.ts", "packages/app/src/b.ts"]);
    git(repository.dir, ["mv", "other.ts", "elsewhere.ts"]);
    expect(since(head(), "packages/app")).toStrictEqual({
      ok: true,
      renames: [{ from: "src/a.ts", to: "src/b.ts" }],
    });
  });

  test("returns a name with a space or a newline whole", () => {
    repository.write({ "a b.ts": BODY });
    repository.commit();
    git(repository.dir, ["mv", "a b.ts", "c\nd.ts"]);
    expect(since(head())).toStrictEqual({
      ok: true,
      renames: [{ from: "a b.ts", to: "c\nd.ts" }],
    });
  });

  test("leaves .git/index as it was, and writes no ref", () => {
    repository.write({ "a.ts": BODY, "b.ts": "other\n" });
    repository.commit();
    git(repository.dir, ["mv", "a.ts", "c.ts"]);
    // b.ts keeps its content but not the modification time the index caches: stale stat data, which
    // `git diff` writes back to the index every time, whatever --no-optional-locks says.
    const stale = new Date("2020-01-01T00:00:00Z");
    utimesSync(path.join(repository.dir, "b.ts"), stale, stale);
    const index = path.join(repository.dir, ".git/index");
    const before = readFileSync(index);
    const refs = git(repository.dir, ["for-each-ref"]);
    since(head());
    expect(readFileSync(index).equals(before)).toBe(true);
    expect(git(repository.dir, ["for-each-ref"])).toBe(refs);
  });

  test("answers why when git cannot list them", () => {
    repository.write({ "a.ts": BODY });
    repository.commit();
    const read = since("0".repeat(40));
    expect(read).toMatchObject({ ok: false });
    expect(read).toHaveProperty("message", expect.stringMatching(/\S/u));
    expect(since(head(), "missing")).toMatchObject({ ok: false });
  });
});

describe("gitPresence", () => {
  test("is present in a repository's folder and in a subfolder of it", () => {
    repository.write({ "packages/app/a.ts": "" });
    expect(Effect.runSync(gitPresence(repository.dir))).toStrictEqual({ kind: "present" });
    expect(Effect.runSync(gitPresence(path.join(repository.dir, "packages/app")))).toStrictEqual({
      kind: "present",
    });
  });

  test("is absent outside a repository, and inside its .git folder", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "holdline-no-repository-"));
    const outside = Effect.runSync(gitPresence(dir));
    rmSync(dir, { recursive: true, force: true });
    const absent = { kind: "absent", cause: "not-a-repository" };
    expect(outside).toStrictEqual(absent);
    expect(Effect.runSync(gitPresence(path.join(repository.dir, ".git")))).toStrictEqual(absent);
  });

  test("is absent, git not found, when no git is on the PATH", () => {
    vi.stubEnv("PATH", "");
    try {
      expect(Effect.runSync(gitPresence(repository.dir))).toStrictEqual({
        kind: "absent",
        cause: "git-not-found",
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
