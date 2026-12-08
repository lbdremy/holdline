// Knip's findings named, merged and ordered, on plain values.
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import type { KnipReport } from "../../contracts/knipReport.js";
import { byPlace, initialEntries, merged, uniqueOrdered } from "./findings.logic.js";

const finding = (file: string, type = "exports", name = "a"): KnipReport["findings"][number] => ({
  file,
  type,
  name,
});

/** A short string from a few characters, so that reports share findings, an astral one among them. */
const part = fc.string({ unit: fc.constantFrom("a", "B", "é", "\u{1F600}", "/"), maxLength: 3 });

/** The text a finding or a hint is told apart by. */
const findingText = ({ file, type, name }: KnipReport["findings"][number]): string =>
  [file, type, name].join("\u0000");
const hintText = ({ type, identifier }: KnipReport["hints"][number]): string =>
  [type, identifier].join("\u0000");

/** Plain objects, as JSON.parse gives them, so that two equal ones are strictly equal. */
const PLAIN = { noNullPrototype: true } as const;

const report: fc.Arbitrary<KnipReport> = fc.record(
  {
    reported: fc.array(part, { maxLength: 4 }),
    findings: fc.array(fc.record({ file: part, type: part, name: part }, PLAIN), {
      maxLength: 6,
    }),
    hints: fc.array(fc.record({ type: part, identifier: part }, PLAIN), { maxLength: 3 }),
    hintsGiven: fc.boolean(),
    configLoadErrors: fc.boolean(),
  },
  PLAIN,
);

describe("merged", () => {
  test("is the same whatever the order of the reports, and merging it again changes nothing", () => {
    const reportsAndShuffled = fc
      .array(report, { maxLength: 4 })
      .chain((reports) =>
        fc.tuple(
          fc.constant(reports),
          fc.shuffledSubarray(reports, { minLength: reports.length, maxLength: reports.length }),
        ),
      );
    fc.assert(
      fc.property(reportsAndShuffled, ([reports, shuffled]) => {
        const once = merged(reports);
        expect(merged(shuffled)).toStrictEqual(once);
        expect(merged([...reports, ...reports])).toStrictEqual(once);
        expect(merged([once])).toStrictEqual(once);
        expect(merged([once, ...reports])).toStrictEqual(once);
      }),
      { seed: 20_261_207 },
    );
  });

  test("holds every finding, hint and reported type of every report, each once", () => {
    fc.assert(
      fc.property(fc.array(report, { maxLength: 4 }), (reports) => {
        const { reported, findings, hints } = merged(reports);
        const texts = findings.map((each) => findingText(each));
        expect(new Set(texts).size).toBe(texts.length);
        expect(new Set(reported).size).toBe(reported.length);
        const all = {
          findings: new Set(
            reports.flatMap((each) => each.findings.map((item) => findingText(item))),
          ),
          hints: new Set(reports.flatMap((each) => each.hints.map((item) => hintText(item)))),
          reported: new Set(reports.flatMap((each) => each.reported)),
        };
        expect(new Set(texts)).toStrictEqual(all.findings);
        expect(new Set(hints.map((item) => hintText(item)))).toStrictEqual(all.hints);
        expect(new Set(reported)).toStrictEqual(all.reported);
      }),
      { seed: 20_261_207 },
    );
  });

  test("counts a type as reported when any report reports it", () => {
    const left = {
      reported: ["exports"],
      findings: [],
      hints: [],
      hintsGiven: true,
      configLoadErrors: false,
    };
    const right = {
      reported: ["devDependencies", "exports"],
      findings: [],
      hints: [],
      hintsGiven: false,
      configLoadErrors: false,
    };
    expect(merged([left, right]).reported).toStrictEqual(["devDependencies", "exports"]);
  });

  test("gives the hints when any report's run gave them, and none when no report's did", () => {
    const given = {
      reported: [],
      findings: [],
      hints: [],
      hintsGiven: true,
      configLoadErrors: false,
    };
    const unseen = { ...given, hintsGiven: false, configLoadErrors: false };
    expect(merged([unseen, given]).hintsGiven).toBe(true);
    expect(merged([unseen, unseen]).hintsGiven).toBe(false);
    expect(merged([]).hintsGiven).toBe(false);
  });

  test("orders the hints by type, then identifier", () => {
    const hints = [
      { type: "entry-redundant", identifier: "src/index.ts" },
      { type: "entry-empty", identifier: "src/nope.ts" },
      { type: "entry-empty", identifier: "src/a.ts" },
    ];
    expect(
      merged([{ reported: [], findings: [], hints, hintsGiven: true, configLoadErrors: false }])
        .hints,
    ).toStrictEqual([
      { type: "entry-empty", identifier: "src/a.ts" },
      { type: "entry-empty", identifier: "src/nope.ts" },
      { type: "entry-redundant", identifier: "src/index.ts" },
    ]);
  });
});

describe("the order of findings and entries", () => {
  test("is by file, type and name, each by code point: package.json, then src/B.ts, then src/a.ts", () => {
    const findings = [finding("src/a.ts"), finding("package.json", "dependencies", "left-pad")];
    const entries = initialEntries([...findings, finding("src/B.ts")]);
    expect(entries.map(({ file }) => file)).toStrictEqual(["package.json", "src/B.ts", "src/a.ts"]);
  });

  test("puts a character beyond U+FFFF after U+FFFD, as its code point says", () => {
    // In UTF-16 units, 😀 (U+1F600) starts with U+D83D and would sort before U+FFFD.
    const entries = initialEntries([finding("\u{1F600}.ts"), finding("�.ts")]);
    expect(entries.map(({ file }) => file)).toStrictEqual(["�.ts", "\u{1F600}.ts"]);
  });

  test("is one order: byPlace sorts findings as uniqueOrdered and merged order them", () => {
    const findings = fc.array(fc.record({ file: part, type: part, name: part }, PLAIN), {
      maxLength: 8,
    });
    fc.assert(
      fc.property(findings, (values) => {
        const ordered = uniqueOrdered(values, ({ file, type, name }) => [file, type, name]);
        const once = new Map<string, KnipReport["findings"][number]>();
        for (const item of values) {
          once.set(findingText(item), item);
        }
        const sorted = [...once.values()];
        sorted.sort(byPlace);
        expect(ordered).toStrictEqual(sorted);
        expect(
          merged([
            {
              reported: [],
              findings: values,
              hints: [],
              hintsGiven: true,
              configLoadErrors: false,
            },
          ]).findings,
        ).toStrictEqual(ordered);
      }),
    );
  });

  test("puts a shorter name first when it begins the longer", () => {
    const entries = initialEntries([
      finding("a.ts", "exports", "ab"),
      finding("a.ts", "exports", "a"),
    ]);
    expect(entries.map(({ name }) => name)).toStrictEqual(["a", "ab"]);
  });
});

describe("initialEntries", () => {
  test("writes one entry per finding, each once, with the reason debt", () => {
    expect(initialEntries([finding("a.ts"), finding("a.ts"), finding("b.ts")])).toStrictEqual([
      { file: "a.ts", type: "exports", name: "a", reason: "debt" },
      { file: "b.ts", type: "exports", name: "a", reason: "debt" },
    ]);
  });
});
