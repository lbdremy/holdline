import { describe, expect, test } from "vitest";
import { compareStamps, isFormatName, isStamp, readStampUrl, stampUrl } from "./stamp.js";

describe("stampUrl", () => {
  test("names the format's JSON Schema in the package published at the stamp", () => {
    expect(stampUrl("oxlint-baseline", "0.1.0")).toBe(
      "https://unpkg.com/@lbdremy/holdline@0.1.0/json/oxlint-baseline.schema.json",
    );
  });

  test("is read back as the format and stamp it was made from", () => {
    expect(readStampUrl(stampUrl("check-answer", "12.0.3"))).toStrictEqual({
      format: "check-answer",
      stamp: "12.0.3",
    });
  });
});

describe("readStampUrl", () => {
  test.each([
    [
      "https://unpkg.com/@lbdremy/holdline@0.1.0/json/oxlint-baseline.schema.json",
      "oxlint-baseline",
      "0.1.0",
    ],
    [
      "https://unpkg.com/@lbdremy/holdline@0.10.0/json/knip-baseline.schema.json",
      "knip-baseline",
      "0.10.0",
    ],
    ["https://unpkg.com/@lbdremy/holdline@1.2.3/json/a.schema.json", "a", "1.2.3"],
    [
      "https://unpkg.com/@lbdremy/holdline@0.1.0/json/eslint-baseline.schema.json",
      "eslint-baseline",
      "0.1.0",
    ],
    ["https://unpkg.com/@lbdremy/holdline@0.1.0/json/format2.schema.json", "format2", "0.1.0"],
  ])("reads %s as %s at %s", (url, format, stamp) => {
    expect(readStampUrl(url)).toStrictEqual({ format, stamp });
  });

  test.each([
    [
      "a pre-release stamp",
      "https://unpkg.com/@lbdremy/holdline@0.1.0-rc.1/json/oxlint-baseline.schema.json",
    ],
    [
      "a stamp of two parts",
      "https://unpkg.com/@lbdremy/holdline@0.1/json/oxlint-baseline.schema.json",
    ],
    [
      "a stamp with a v",
      "https://unpkg.com/@lbdremy/holdline@v0.1.0/json/oxlint-baseline.schema.json",
    ],
    [
      "a leading zero in the minor part",
      "https://unpkg.com/@lbdremy/holdline@0.01.0/json/oxlint-baseline.schema.json",
    ],
    [
      "a leading zero in the major part",
      "https://unpkg.com/@lbdremy/holdline@00.1.0/json/oxlint-baseline.schema.json",
    ],
    [
      "another host",
      "https://cdn.jsdelivr.net/npm/@lbdremy/holdline@0.1.0/json/oxlint-baseline.schema.json",
    ],
    ["plain http", "http://unpkg.com/@lbdremy/holdline@0.1.0/json/oxlint-baseline.schema.json"],
    // The unscoped name belongs to another package since 2026-12-04; nothing was stamped with it.
    ["the unscoped name", "https://unpkg.com/holdline@0.1.0/json/oxlint-baseline.schema.json"],
    ["another scope", "https://unpkg.com/@other/holdline@0.1.0/json/oxlint-baseline.schema.json"],
    [
      "another package",
      "https://unpkg.com/@lbdremy/holdline-x@0.1.0/json/oxlint-baseline.schema.json",
    ],
    [
      "another folder",
      "https://unpkg.com/@lbdremy/holdline@0.1.0/schemas/oxlint-baseline.schema.json",
    ],
    ["no folder", "https://unpkg.com/@lbdremy/holdline@0.1.0/oxlint-baseline.schema.json"],
    ["another extension", "https://unpkg.com/@lbdremy/holdline@0.1.0/json/oxlint-baseline.json"],
    [
      "an upper-case format",
      "https://unpkg.com/@lbdremy/holdline@0.1.0/json/Oxlint-Baseline.schema.json",
    ],
    [
      "a format starting with a digit",
      "https://unpkg.com/@lbdremy/holdline@0.1.0/json/1baseline.schema.json",
    ],
    [
      "a format with an underscore",
      "https://unpkg.com/@lbdremy/holdline@0.1.0/json/oxlint_baseline.schema.json",
    ],
    ["text before", " https://unpkg.com/@lbdremy/holdline@0.1.0/json/oxlint-baseline.schema.json"],
    ["text after", "https://unpkg.com/@lbdremy/holdline@0.1.0/json/oxlint-baseline.schema.json#"],
    [
      "an upper-case host",
      "https://UNPKG.com/@lbdremy/holdline@0.1.0/json/oxlint-baseline.schema.json",
    ],
    ["the empty string", ""],
  ])("refuses %s", (_case, url) => {
    expect(readStampUrl(url)).toBeNull();
  });
});

describe("isStamp and isFormatName", () => {
  test.each([
    ["0.1.0", true],
    ["10.20.30", true],
    ["0.1", false],
    ["0.1.0-rc.1", false],
    ["v0.1.0", false],
    ["0.1.0 ", false],
    ["0.01.0", false],
    ["00.1.0", false],
    ["0.1.00", false],
    ["0.10.0", true],
  ])("isStamp(%j) is %s", (text, expected) => {
    expect(isStamp(text)).toBe(expected);
  });

  test.each([
    ["oxlint-baseline", true],
    ["a", true],
    ["Oxlint", false],
    ["-a", false],
    ["", false],
  ])("isFormatName(%j) is %s", (text, expected) => {
    expect(isFormatName(text)).toBe(expected);
  });
});

describe("compareStamps", () => {
  test.each([
    ["0.10.0", "0.9.0", 1],
    ["0.9.0", "0.10.0", -1],
    ["1.0.0", "0.99.99", 1],
    ["0.3.0", "0.3.0", 0],
    ["0.3.1", "0.3.0", 1],
    ["0.2.0", "0.3.0", -1],
    ["2.0.0", "10.0.0", -1],
  ])("orders %s against %s as %i", (a, b, sign) => {
    expect(Math.sign(compareStamps(a, b))).toBe(sign);
  });
});
