// `holdline oxlint raise` and git, run as a project runs it: the raise writes the baseline and
// nothing else, the `git commit` line it prints commits the baseline alone, and `check --base`
// reports the raise as grown until the base holds it. One `describe` per acceptance criterion.
import { spawnSync } from "node:child_process";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { git, pointOriginMainAt } from "../adapters/testing/fixtureRepository.js";
import {
  BASELINE,
  COMMIT_LINE,
  RAISED,
  REPORT,
  raiseProject,
} from "./testing/oxlintRaiseProject.js";
import type { RaiseProject } from "./testing/oxlintRaiseProject.js";
import { runHoldline } from "./testing/runHoldline.js";

let project: RaiseProject;

beforeEach(() => {
  project = raiseProject();
});

afterEach(() => {
  project.repository.remove();
});

/** The `PATH` this process was given, which finds git and sh: a child prints it. */
const inheritedPath = (): string =>
  spawnSync(process.execPath, ["-p", "process.env.PATH"], { encoding: "utf8" }).stdout.trim();

describe("ac-file-only: the raise writes the baseline and nothing else", () => {
  test("no ref, no index, no other file changes", () => {
    project.repository.write({ ".oxlintrc.json": "{}\n" });
    project.commit();
    project.repository.write({ ".oxlintrc.json": '{ "rules": { "no-console": "error" } }\n' });
    const refs = (): string => git(project.repository.dir, ["show-ref", "--head"]);
    const before = refs();
    expect(project.raise().code).toBe(0);
    expect(refs()).toBe(before);
    expect(git(project.repository.dir, ["diff", "--cached", "--name-only"])).toBe("");
    expect(git(project.repository.dir, ["status", "--porcelain"])).toBe(
      " M .oxlintrc.json\n M oxlint-baseline.json\n",
    );
  });
});

describe("ac-next-command: the printed git commit line commits the baseline alone", () => {
  test("run as copied, with another file staged", () => {
    const { dir } = project.repository;
    project.commit();
    project.repository.write({ "notes.md": "staged\n" });
    git(dir, ["add", "notes.md"]);
    const ran = project.raise();
    expect(ran.code).toBe(0);
    expect(ran.stdout).not.toContain("git add");
    expect(ran.stdout).not.toContain("push");
    const line = ran.stdout.split("\n").find((text) => text.startsWith("  git commit "));
    expect(line).toBe(COMMIT_LINE);
    const committed = spawnSync("sh", ["-c", String(line)], {
      cwd: dir,
      encoding: "utf8",
      env: {
        PATH: inheritedPath(),
        HOME: dir,
        GIT_AUTHOR_NAME: "holdline",
        GIT_AUTHOR_EMAIL: "holdline@example.invalid",
        GIT_COMMITTER_NAME: "holdline",
        GIT_COMMITTER_EMAIL: "holdline@example.invalid",
        GIT_CONFIG_COUNT: "1",
        GIT_CONFIG_KEY_0: "commit.gpgsign",
        GIT_CONFIG_VALUE_0: "false",
      },
    });
    expect(committed.status).toBe(0);
    expect(git(dir, ["show", "--name-only", "--format=", "HEAD"])).toBe(`${BASELINE}\n`);
    expect(git(dir, ["log", "-1", "--format=%B"])).toBe(
      "chore(oxlint): raise oxlint-baseline.json, 2 added, 1 raised\n\n",
    );
    expect(git(dir, ["diff", "--cached", "--name-only"])).toBe("notes.md\n");
    expect(project.repository.read(BASELINE)).toBe(RAISED);
  });
});

describe("ac-red: a committed raise is grown against a base that does not hold it", () => {
  test("check --base origin/main exits 1, listing the entries grown", () => {
    project.commit();
    expect(project.raise().code).toBe(0);
    project.repository.commit("raise");
    pointOriginMainAt(project.repository.dir, "HEAD~1");
    const ran = runHoldline(["oxlint", "check", "--base", "origin/main"], {
      cwd: project.repository.dir,
      input: REPORT,
    });
    expect(ran.code).toBe(1);
    expect(ran.stdout).toContain("✗ grown since origin/main");
    expect(ran.stdout).toContain("src/b.ts  no-console   diagnostic  0 → 1, new");
  });
});

describe("holdline oxlint raise --help", () => {
  test("shows --reason <text> and no --base", () => {
    project.commit();
    const ran = runHoldline(["oxlint", "raise", "--help"], {
      cwd: project.repository.dir,
      input: "",
    });
    expect(ran.stdout).toContain("--reason <text>");
    expect(ran.stdout).not.toContain("--base");
  });
});
