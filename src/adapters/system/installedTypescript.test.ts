// The installed `typescript` package, in temporary folders holding a package at each level: found in
// the working folder or the nearest folder above it, and its absence or a malformed manifest
// answered as such.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Effect } from "effect";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { installedTypescript } from "./installedTypescript.js";

let root: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-typescript-")));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** The manifest of the `typescript` package under `folder`, from the temporary root. */
const manifestIn = (folder: string): string =>
  path.join(root, folder, "node_modules/typescript/package.json");

/** Writes `text` as the `typescript` package's manifest under `folder`. */
function install(folder: string, text: string): void {
  mkdirSync(path.dirname(manifestIn(folder)), { recursive: true });
  writeFileSync(manifestIn(folder), text);
}

const installedFrom = (folder: string): unknown => {
  mkdirSync(path.join(root, folder), { recursive: true });
  return Effect.runSync(installedTypescript(path.join(root, folder)));
};

const PACKAGE = (version: string): string => JSON.stringify({ name: "typescript", version });

describe("installedTypescript", () => {
  test("finds the package in the working folder", () => {
    install("project", PACKAGE("7.0.2"));
    expect(installedFrom("project")).toStrictEqual({
      kind: "version",
      version: "7.0.2",
      file: manifestIn("project"),
    });
  });

  test("finds the nearest package above the working folder", () => {
    install("", PACKAGE("5.9.3"));
    install("repo", PACKAGE("7.0.2"));
    expect(installedFrom("repo/packages/app")).toStrictEqual({
      kind: "version",
      version: "7.0.2",
      file: manifestIn("repo"),
    });
  });

  test("answers none when no folder up to the root has one", () => {
    expect(installedFrom("empty/project")).toStrictEqual({ kind: "none" });
  });

  // JSON.parse's message is Node's: only the file is checked.
  test("answers a manifest that is not JSON as unreadable, naming the file", () => {
    install("project", "{oops");
    expect(installedFrom("project")).toMatchObject({
      kind: "unreadable",
      file: manifestIn("project"),
    });
  });

  test.each([
    { name: "a manifest without a version", text: JSON.stringify({ name: "typescript" }) },
    { name: "a version that is not text", text: JSON.stringify({ version: 7 }) },
  ])("answers $name as unreadable, naming the file", ({ text }) => {
    install("project", text);
    expect(installedFrom("project")).toStrictEqual({
      kind: "unreadable",
      file: manifestIn("project"),
      message: "it declares no version",
    });
  });
});
