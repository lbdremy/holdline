import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { snapshot } from "./workingTree.js";

const made: string[] = [];

afterEach(() => {
  for (const root of made.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

function write(root: string, files: Readonly<Record<string, string>>): void {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
}

/** A folder holding `files`, removed after the test. */
function tree(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(path.join(tmpdir(), "holdline-tree-"));
  made.push(root);
  write(root, files);
  return root;
}

/** The text of each of `files`, or `null` when it does not exist. */
function read(root: string, files: readonly string[]): Readonly<Record<string, string | null>> {
  return Object.fromEntries(
    files.map((file) => {
      const absolute = path.join(root, file);
      return [file, existsSync(absolute) ? readFileSync(absolute, "utf8") : null];
    }),
  );
}

describe("a snapshot", () => {
  test("restores modified, created, deleted and added folder files, and no other", () => {
    const root = tree({
      "modified.txt": "before\n",
      "deleted.txt": "kept\n",
      "json/schema.json": "{}\n",
      "json/removed.json": "[]\n",
      "unrelated.txt": "committed\n",
    });
    const restore = snapshot(root, ["modified.txt", "created.txt", "deleted.txt"], ["json"]);
    write(root, {
      "modified.txt": "after\n",
      "created.txt": "new\n",
      "json/schema.json": "changed\n",
      "json/deep/added.json": "added\n",
      "unrelated.txt": "an uncommitted edit\n",
    });
    rmSync(path.join(root, "deleted.txt"));
    rmSync(path.join(root, "json/removed.json"));
    restore();
    const files = [
      "modified.txt",
      "created.txt",
      "deleted.txt",
      "json/schema.json",
      "json/removed.json",
      "json/deep/added.json",
      "unrelated.txt",
    ];
    expect(read(root, files)).toStrictEqual({
      "modified.txt": "before\n",
      "created.txt": null,
      "deleted.txt": "kept\n",
      "json/schema.json": "{}\n",
      "json/removed.json": "[]\n",
      "json/deep/added.json": null,
      "unrelated.txt": "an uncommitted edit\n",
    });
  });

  test("removes a folder that did not exist", () => {
    const root = tree({});
    const restore = snapshot(root, [], ["json"]);
    write(root, { "json/schema.json": "{}\n" });
    restore();
    expect(existsSync(path.join(root, "json"))).toBe(false);
  });
});
