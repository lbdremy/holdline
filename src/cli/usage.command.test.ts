import { describe, expect, test } from "vitest";
import { usageAsked } from "./usage.command.js";

describe("usageAsked", () => {
  test.each([
    { args: ["--usage"], format: "kdl" },
    { args: ["--usage", "--usage-format", "kdl"], format: "kdl" },
    { args: ["--usage", "--usage-format", "json"], format: "json" },
    { args: ["--usage-format", "json", "--usage"], format: "json" },
    { args: ["--usage", "--usage-format=json"], format: "json" },
    { args: ["--usage-format=kdl", "--usage"], format: "kdl" },
  ])("answers $format for $args", ({ args, format }) => {
    expect(usageAsked(args)).toBe(format);
  });

  test.each([
    { args: [] },
    { args: ["--help"] },
    { args: ["frobnicate", "--usage"] },
    { args: ["--usage", "--colour"] },
    { args: ["--usage", "--usage"] },
    { args: ["--", "--usage"] },
    { args: ["--usage-format", "json"] },
    { args: ["--usage", "--usage-format"] },
    { args: ["--usage", "--usage-format", "yaml"] },
    { args: ["--usage", "--usage-format=yaml"] },
    { args: ["--usage-format", "--usage", "json"] },
    { args: ["--usage", "--usage-format", "json", "--json"] },
  ])("leaves $args to the runner", ({ args }) => {
    expect(usageAsked(args)).toBeUndefined();
  });
});
