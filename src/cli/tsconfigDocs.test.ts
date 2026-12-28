// The docs of the TypeScript commands against what holdline does since `split` left it: the upgrade
// section gives the refusals as holdline prints them and the command that still splits an old
// baseline, no living page names the removed command, and the release notes say that it is gone.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { LEGACY_REFUSAL, legacyRefusalAt } from "../core/tsconfig/configBaseline.logic.js";
import { ROOT } from "./testing/typeEscapes/samples.js";

const SPLIT = "npx @lbdremy/holdline@0.3.0 tsconfig split";

const readRootFile = (file: string): string => readFileSync(path.join(ROOT, file), "utf8");

const collapsed = (text: string): string => text.replaceAll(/\s+/gu, " ");

/** The `## <heading>` section of docs/tsconfig.md, up to the next `## `; a page without it fails the
 *  test, so that a renamed heading never passes for a section that says nothing. */
const section = (heading: string): string => {
  const [, after] = readRootFile("docs/tsconfig.md").split(`\n## ${heading}\n`);
  if (after === undefined) {
    throw new Error(`docs/tsconfig.md has no section "${heading}"`);
  }
  return after.split("\n## ")[0] ?? "";
};

const markdownUnder = (folder: string): readonly string[] =>
  readdirSync(path.join(ROOT, folder), { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".md") || file.endsWith(".mdx"))
    .map((file) => file.replaceAll("\\", "/"));

const ARCHIVED = ["briefs/", "specs/", "plans/", "releases/"];

describe("the docs of holdline tsconfig", () => {
  test("give the upgrade from 0.2.0 with the refusals and the command of 0.3.0", () => {
    const upgrade = section("Upgrading from 0.2.0");
    expect(upgrade).toContain(`✗ ${LEGACY_REFUSAL.message}`);
    expect(upgrade).toContain(`✗ ${legacyRefusalAt("HEAD", "prune").message}`);
    expect(upgrade).toContain(
      `\`\`\`sh\n${SPLIT}\n\`\`\`\n\n\`\`\`\n✓ split tsconfig-baseline.json (0.1.0) into 3 files`,
    );
    expect(upgrade).toMatch(
      /\n1\. Change the wiring[\s\S]*\n2\. Format the files[\s\S]*\n3\. Commit the split/u,
    );
  });

  test("name the removed command on no living page", () => {
    const pages = markdownUnder("docs").filter(
      (page) => !ARCHIVED.some((folder) => page.startsWith(folder)),
    );
    expect(pages).toStrictEqual(
      expect.arrayContaining(["tsconfig.md", "formats.md", "cli/reference.md"]),
    );
    const naming = pages.filter((page) =>
      collapsed(readRootFile(`docs/${page}`)).includes("holdline tsconfig split"),
    );
    expect(naming).toStrictEqual([]);
    expect(section("Exit codes")).not.toContain("`split`");
    expect(section("`--json`")).not.toContain("`split`");
  });

  test("say in the release notes that split is removed, and what splits an old file", () => {
    const entries = markdownUnder("docs/releases").flatMap((notes) =>
      collapsed(readRootFile(`docs/releases/${notes}`))
        .split(" - ")
        .filter((item) => item.startsWith("**Breaking:** `holdline tsconfig split` is removed")),
    );
    expect(entries).toHaveLength(1);
    expect(entries[0]).toContain(SPLIT);
  });
});
