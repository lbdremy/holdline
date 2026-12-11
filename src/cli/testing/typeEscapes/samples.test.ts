// The samples' check on hand-made listings and reports: too few samples, a failing sample without
// its counterpart, orphaned samples and expectations, and a report that differs from the
// expectation are each named with their sample; samples that hold give no problem.
import { describe, expect, test } from "vitest";
import { leadingComment, sampleFile, sampleProblems } from "./samples.js";
import type { PluginDiagnostic, RuleListing, Sample } from "./samples.js";

const FOLDER = "noTypePredicate";
const RULE = "no-type-predicate";

/** A sample at `samplePath`, its side read from the path. */
const sample = (samplePath: string, noEscapeFree?: string): Sample => ({
  path: samplePath,
  side: samplePath.startsWith("fails/") ? "fails" : "passes",
  title: "A form.",
  noEscapeFree,
});

/** The listing of `paths`, each failing sample expected at line 1 and each passing one at none. */
const listing = (
  samples: readonly Sample[],
  expected: Readonly<Record<string, readonly number[]>> = Object.fromEntries(
    samples.map((entry) => [entry.path, entry.side === "fails" ? [1] : []]),
  ),
): RuleListing => ({ rule: RULE, folder: FOLDER, samples, expected });

/** A diagnostic of `rule` on the sample at `samplePath`, at `line`. */
const reported = (samplePath: string, line: number, rule: string = RULE): PluginDiagnostic => ({
  file: sampleFile(FOLDER, samplePath),
  rule,
  line,
  message: "reported",
});

const PAIRED = [
  sample("fails/arrow.ts"),
  sample("fails/method.ts"),
  sample("passes/arrow.ts"),
  sample("passes/method.ts"),
];

/** What the plugin reports on `PAIRED` when the samples hold. */
const HOLDING = [reported("fails/arrow.ts", 1), reported("fails/method.ts", 1)];

describe("sampleProblems", () => {
  test("samples that hold give no problem", () => {
    expect(sampleProblems([listing(PAIRED)], HOLDING)).toStrictEqual([]);
  });

  test.each([
    [1, ["noTypePredicate: 1 fails sample(s), at least 2 needed"]],
    [2, []],
    [3, []],
  ] as const)("%i failing sample(s) give %j", (count, problems) => {
    const fails = ["a", "b", "c"].slice(0, count).map((name) => `fails/${name}.ts`);
    const samples = [
      ...fails.map((samplePath) => sample(samplePath)),
      ...fails.map((samplePath) => sample(samplePath.replace("fails/", "passes/"))),
      sample("passes/extra.ts"),
      sample("passes/other.ts"),
    ];
    const report = fails.map((samplePath) => reported(samplePath, 1));
    expect(sampleProblems([listing(samples)], report)).toStrictEqual(problems);
  });

  test.each([
    [1, ["noTypePredicate: 1 passes sample(s), at least 2 needed"]],
    [2, []],
    [3, []],
  ] as const)("%i passing sample(s) give %j", (count, problems) => {
    const passes = ["a", "b", "c"].slice(0, count).map((name) => sample(`passes/${name}.ts`));
    const fails = [sample("fails/x.ts", "none"), sample("fails/y.ts", "none")];
    const report = [reported("fails/x.ts", 1), reported("fails/y.ts", 1)];
    expect(sampleProblems([listing([...fails, ...passes])], report)).toStrictEqual(problems);
  });

  test("a failing sample with neither a namesake nor a `No escape-free form:` line is named", () => {
    const samples = PAIRED.filter((entry) => entry.path !== "passes/arrow.ts");
    const withExtra = [...samples, sample("passes/other.ts")];
    expect(sampleProblems([listing(withExtra)], HOLDING)).toStrictEqual([
      'noTypePredicate/fails/arrow.ts: no namesake under passes/ and no "No escape-free form: <why>." line',
    ]);
  });

  test("a failing sample that says why it has no escape-free form is not named", () => {
    const samples = [
      sample("fails/arrow.ts", "the library asks for it"),
      sample("fails/method.ts"),
      sample("passes/method.ts"),
      sample("passes/other.ts"),
    ];
    expect(sampleProblems([listing(samples)], HOLDING)).toStrictEqual([]);
  });

  test("a sample without an expectation is named", () => {
    const { "fails/method.ts": _dropped, ...expected } = listing(PAIRED).expected;
    expect(sampleProblems([listing(PAIRED, expected)], HOLDING)).toStrictEqual([
      "noTypePredicate/fails/method.ts: no expectation in expected.ts",
    ]);
  });

  test("an expectation without a sample is named", () => {
    const expected = { ...listing(PAIRED).expected, "fails/gone.ts": [1] };
    expect(sampleProblems([listing(PAIRED, expected)], HOLDING)).toStrictEqual([
      'noTypePredicate/expected.ts: "fails/gone.ts" names no sample',
    ]);
  });

  test.each([
    [
      "a passing sample reported",
      [...HOLDING, reported("passes/arrow.ts", 4)],
      ["noTypePredicate/passes/arrow.ts: a passing sample reported at [4]"],
    ],
    [
      "a failing sample reported at another line",
      [reported("fails/arrow.ts", 2), reported("fails/method.ts", 1)],
      ["noTypePredicate/fails/arrow.ts: reported at [2], expected [1]"],
    ],
    [
      "a failing sample reported twice",
      [...HOLDING, reported("fails/arrow.ts", 1)],
      ["noTypePredicate/fails/arrow.ts: reported at [1, 1], expected [1]"],
    ],
    [
      "a failing sample not reported",
      [reported("fails/method.ts", 1)],
      ["noTypePredicate/fails/arrow.ts: reported at [], expected [1]"],
    ],
    [
      "a sample reported by another rule of the plugin",
      [...HOLDING, reported("passes/method.ts", 3, "no-assertion-function")],
      ["noTypePredicate/passes/method.ts: reported by no-assertion-function at line 3"],
    ],
  ] as const)("%s is named with its sample", (_case, report, problems) => {
    expect(sampleProblems([listing(PAIRED)], report)).toStrictEqual(problems);
  });

  test("an expectation that contradicts its side is named", () => {
    const expected = { ...listing(PAIRED).expected, "fails/arrow.ts": [], "passes/arrow.ts": [1] };
    const report = [reported("fails/method.ts", 1), reported("passes/arrow.ts", 1)];
    expect(sampleProblems([listing(PAIRED, expected)], report)).toStrictEqual([
      "noTypePredicate/fails/arrow.ts: a failing sample expects no diagnostic",
      "noTypePredicate/passes/arrow.ts: a passing sample expects [1]",
      "noTypePredicate/passes/arrow.ts: a passing sample reported at [1]",
    ]);
  });
});

describe("leadingComment", () => {
  test("reads the title from the first line of the leading // block", () => {
    expect(leadingComment("// A function declaration.\n// More.\nexport {};\n")).toStrictEqual({
      title: "A function declaration.",
      noEscapeFree: undefined,
    });
  });

  test("reads the reason of a `No escape-free form:` line, without its full stop", () => {
    const text = "// A form.\n// No escape-free form: the library asks for it.\nexport {};\n";
    expect(leadingComment(text)).toStrictEqual({
      title: "A form.",
      noEscapeFree: "the library asks for it",
    });
  });

  test("stops at the first line that is not a comment", () => {
    const text = "// A form.\nexport {};\n// No escape-free form: too late.\n";
    expect(leadingComment(text).noEscapeFree).toBeUndefined();
  });
});
