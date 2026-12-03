import { describe, expect, test } from "vitest";
import { suggestSimilar } from "./suggest.js";

describe("suggestSimilar, as Commander suggests", () => {
  test("names the closest option", () => {
    expect(suggestSimilar("--activ", ["--active", "--archived", "--json"])).toBe(
      "\n(Did you mean --active?)",
    );
  });

  test("names every option at the same closest distance, sorted", () => {
    expect(suggestSimilar("--trac", ["--trace", "--track"])).toBe(
      "\n(Did you mean one of --trace, --track?)",
    );
  });

  test("names a command", () => {
    expect(suggestSimilar("lnit", ["lint", "overview"])).toBe("\n(Did you mean lint?)");
  });

  test("names nothing when no candidate is close", () => {
    expect(suggestSimilar("--colour", ["--active", "--json"])).toBe("");
    expect(suggestSimilar("--x", ["--y"])).toBe("");
  });
});
