// The rule pages of type-escapes: the committed docs/type-escapes/<rule>.md are what the generator
// writes from the samples, every code block of theirs is a sample's text, and each failing sample's
// messages are on its rule's page. The page's shape is also held on hand-made sample sets.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { Schema } from "effect";
import { describe, expect, test } from "vitest";
import { freshRulePages, rulePage } from "./testing/typeEscapes/rulePages.js";
import type { RuleSamples } from "./testing/typeEscapes/rulePages.js";
import { listSamples, ROOT, runPlugin, sampleFile } from "./testing/typeEscapes/samples.js";
import type { PluginDiagnostic, Sample } from "./testing/typeEscapes/samples.js";

const readRootFile = (file: string): string => readFileSync(path.join(ROOT, file), "utf8");

/** A committed page's text, empty when it is missing. */
const committed = (file: string): string =>
  existsSync(path.join(ROOT, file)) ? readRootFile(file) : "";

/** Why a committed page is stale, or `undefined` when it holds what the generator writes. */
const staleness = (file: string, text: string, fresh: string): string | undefined =>
  text === fresh ? undefined : `${file} is stale: run pnpm gen:type-escapes-docs`;

/** The text of each code block of a page. */
const codeBlocks = (page: string): readonly string[] =>
  [...page.matchAll(/^```ts\n(?<code>[\s\S]*?)\n```$/gmu)].map(
    (match) => match.groups?.["code"] ?? "",
  );

/** A sample's text after its leading comment. */
const afterComment = (text: string): string => text.replace(/^(?:\/\/[^\n]*\n)+/u, "").trim();

const listings = listSamples();
const pages = freshRulePages();

describe("the committed rule pages", () => {
  test("are one per rule", () => {
    expect(pages.map((page) => page.file)).toStrictEqual([
      "docs/type-escapes/no-type-predicate.md",
      "docs/type-escapes/no-assertion-function.md",
      "docs/type-escapes/no-ambient-value.md",
      "docs/type-escapes/no-definite-assignment.md",
    ]);
  });

  test.each(pages)("$file is what the generator writes", ({ file, text }) => {
    expect(staleness(file, committed(file), text)).toBeUndefined();
  });

  test("a stale page fails naming the page and the command", () => {
    expect(staleness("docs/type-escapes/no-ambient-value.md", "old\n", "new\n")).toBe(
      "docs/type-escapes/no-ambient-value.md is stale: run pnpm gen:type-escapes-docs",
    );
  });

  test("show only code taken from the samples", () => {
    const samples = new Set(
      listings.flatMap((listing) =>
        listing.samples.map((sample) =>
          afterComment(readRootFile(sampleFile(listing.folder, sample.path))),
        ),
      ),
    );
    const blocks = pages.flatMap((page) => codeBlocks(committed(page.file)));
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.filter((block) => !samples.has(block))).toStrictEqual([]);
  });

  test.each(listings)(
    "show each failing sample of $rule, its counterpart and its messages",
    (listing) => {
      const page = committed(`docs/type-escapes/${listing.rule}.md`);
      const failing = listing.samples
        .filter((sample) => sample.side === "fails")
        .map((sample) => sample.path);
      const files = failing.map((samplePath) => sampleFile(listing.folder, samplePath));
      const diagnostics = runPlugin(files, { typeAware: false });
      expect(diagnostics.length).toBeGreaterThanOrEqual(failing.length);
      expect(
        diagnostics.filter((diagnostic) => !page.includes(`\n> ${diagnostic.message}\n`)),
      ).toStrictEqual([]);
      const shown = new Set(codeBlocks(page));
      const missing = failing
        .flatMap((samplePath) => [samplePath, samplePath.replace(/^fails\//u, "passes/")])
        .filter((samplePath) => existsSync(path.join(ROOT, sampleFile(listing.folder, samplePath))))
        .filter(
          (samplePath) =>
            !shown.has(afterComment(readRootFile(sampleFile(listing.folder, samplePath)))),
        );
      expect(missing).toStrictEqual([]);
    },
  );
});

/** A hand-made sample at `samplePath`, its side read from the path. */
const sample = (samplePath: string, title: string, noEscapeFree?: string): Sample => ({
  path: samplePath,
  side: samplePath.startsWith("fails/") ? "fails" : "passes",
  title,
  noEscapeFree,
});

/** The hand-made rule holding `samples`, each text a comment and one line naming its path. */
const handMade = (samples: readonly Sample[]): RuleSamples => ({
  rule: "no-definite-assignment",
  folder: "noDefiniteAssignment",
  samples,
  texts: Object.fromEntries(
    samples.map((entry) => [
      entry.path,
      `// ${entry.title}\n// More.\n// ${entry.path}\ncode();\n`,
    ]),
  ),
});

/** A diagnostic on the hand-made sample at `samplePath`. */
const reported = (samplePath: string, line: number, message: string): PluginDiagnostic => ({
  file: sampleFile("noDefiniteAssignment", samplePath),
  rule: "no-definite-assignment",
  line,
  message,
});

const HEADER = [
  "<!-- Generated from the samples of type-escapes/no-definite-assignment — do not edit by hand. Regenerate with: pnpm gen:type-escapes-docs -->",
  "# type-escapes/no-definite-assignment",
  "Reports a variable or a class field declared with a definite-assignment `!`.",
];
const BLOCK = "```ts\ncode();\n```";

describe("rulePage", () => {
  test("puts a failing sample's messages, in line order, before its counterpart", () => {
    const rule = handMade([sample("fails/a.ts", "A form."), sample("passes/a.ts", "Its fix.")]);
    const diagnostics = [
      reported("fails/a.ts", 5, "second"),
      reported("fails/a.ts", 3, "first"),
      reported("fails/other.ts", 1, "elsewhere"),
    ];
    expect(rulePage(rule, diagnostics)).toBe(
      `${[
        ...HEADER,
        "## A form",
        "Refused:",
        BLOCK,
        "> first",
        "> second",
        "Written without the escape:",
        BLOCK,
      ].join("\n\n")}\n`,
    );
  });

  test("gives the reason of a failing sample without counterpart", () => {
    const rule = handMade([sample("fails/a.ts", "A form.", "nothing else says it")]);
    expect(rulePage(rule, [reported("fails/a.ts", 3, "first")])).toBe(
      `${[
        ...HEADER,
        "## A form",
        "Refused:",
        BLOCK,
        "> first",
        "No escape-free form: nothing else says it.",
      ].join("\n\n")}\n`,
    );
  });

  test("lists a passing sample with no failing namesake under Not reported", () => {
    const rule = handMade([sample("passes/b.ts", "Another form.")]);
    expect(rulePage(rule, [])).toBe(
      `${[...HEADER, "## Not reported", "### Another form", BLOCK].join("\n\n")}\n`,
    );
  });

  test("refuses a sample that holds a triple backtick", () => {
    const rule = handMade([sample("passes/b.ts", "```")]);
    expect(() => rulePage(rule, [])).toThrow("holds a triple backtick");
  });
});

const decodePackage = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({ scripts: Schema.Struct({ "gen:type-escapes-docs": Schema.String }) }),
  ),
);

describe("package.json", () => {
  test("runs the generator as gen:type-escapes-docs", () => {
    expect(decodePackage(readRootFile("package.json")).scripts["gen:type-escapes-docs"]).toBe(
      "tsx src/cli/testing/typeEscapes/writeRulePages.ts",
    );
  });
});
