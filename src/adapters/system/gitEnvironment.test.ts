// What holdline's git is told by the environment it was started in: the repository a hook names is
// left out, so that git finds it from the folder; the index a hook names is kept, and so is a
// repository named with its work tree.
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Effect } from "effect";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { baselineAt, gitFiles, renamesSince } from "./git.js";
import { fixtureRepository, git, hashOf } from "../testing/fixtureRepository.js";
import type { FixtureRepository } from "../testing/fixtureRepository.js";

const BASELINE = "oxlint-baseline.json";

let repository: FixtureRepository;
let app: string;

beforeEach(() => {
  repository = fixtureRepository();
  app = path.join(repository.dir, "app");
  repository.write({ [BASELINE]: "top\n", [`app/${BASELINE}`]: "app\n", "app/old.ts": "one\n" });
  repository.commit();
});

afterEach(() => {
  vi.unstubAllEnvs();
  repository.remove();
});

describe("with GIT_DIR alone, as a hook has it in a worktree", () => {
  beforeEach(() => {
    vi.stubEnv("GIT_DIR", path.join(repository.dir, ".git"));
  });

  test("baselineAt reads the folder's own file", () => {
    expect(Effect.runSync(baselineAt("HEAD", BASELINE, app))).toMatchObject({ text: "app\n" });
  });

  test("gitFiles lists the folder's files", () => {
    const files = ["old.ts", BASELINE];
    expect(Effect.runSync(gitFiles(app))).toStrictEqual({ ok: true, files });
  });

  test("renamesSince names the folder's files", () => {
    git(repository.dir, ["mv", "app/old.ts", "app/new.ts"]);
    const renames = [{ from: "old.ts", to: "new.ts" }];
    const found = Effect.runSync(renamesSince(hashOf(repository.dir), app));
    expect(found).toStrictEqual({ ok: true, renames });
  });
});

test("the index that a hook names is the one read", () => {
  vi.stubEnv("GIT_INDEX_FILE", path.join(repository.dir, ".git/next-index"));
  git(repository.dir, ["read-tree", "HEAD"]);
  repository.write({ "app/.gitignore": "ignored.ts\n", "app/ignored.ts": "" });
  git(repository.dir, ["add", "--force", "app/ignored.ts"]);
  expect(Effect.runSync(gitFiles(app))).toHaveProperty(
    "files",
    expect.arrayContaining(["ignored.ts"]),
  );
});

test("a repository named with its work tree is the one read", () => {
  const elsewhere = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-git-dir-")));
  const kept = path.join(elsewhere, "kept.git");
  git(repository.dir, ["clone", "--quiet", "--bare", repository.dir, kept]);
  rmSync(path.join(repository.dir, ".git"), { recursive: true });
  vi.stubEnv("GIT_DIR", kept);
  vi.stubEnv("GIT_WORK_TREE", repository.dir);
  const read = Effect.runSync(baselineAt("HEAD", BASELINE, app));
  rmSync(elsewhere, { recursive: true, force: true });
  expect(read).toMatchObject({ text: "app\n" });
});
