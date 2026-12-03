import { describe, expect, test } from "vitest";
import { refusalPath } from "./render.js";

describe("refusalPath", () => {
  test.each<readonly [string, ReadonlyArray<PropertyKey>, "bracketed" | "dotted", string]>([
    ["the root, bracketed", [], "bracketed", ""],
    ["the root, dotted", [], "dotted", ""],
    ["keys and indices, bracketed", ["criteria", 2, "refs", 0], "bracketed", "criteria[2].refs[0]"],
    ["keys and indices, dotted", ["a", 0, "b"], "dotted", "a.0.b"],
    ["consecutive indices, bracketed", ["grid", 1, 2], "bracketed", "grid[1][2]"],
  ])("renders %s", (_name, path, notation, expected) => {
    expect(refusalPath(path, notation)).toBe(expected);
  });
});
