// git's files in a fixture repository: tracked and untracked unignored, each once, relative to the
// folder asked; the failure outside a repository; and the baseline as a commit holds it.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Effect } from "effect";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { baselineAt, gitFiles } from "./git.js";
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
