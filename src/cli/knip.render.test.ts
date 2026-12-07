// The text of a Knip answer: the line of a baseline written, and a refusal's sentence, the hints of
// a `config-hints` refusal aligned on the widest type.
import { describe, expect, test } from "vitest";
import type { KnipAnswer } from "../contracts/knipAnswer.js";
import { knipRefusalNote, renderKnipAnswer } from "./knip.render.js";

const EMPTY = { past: [], stale: [], unreasoned: [], hints: [] };

const written = (entries: number): KnipAnswer => ({
  tool: "knip",
  command: "init",
  ok: true,
  ...EMPTY,
  written: { file: "knip-baseline.json", entries, debt: entries },
});

const refusedFor = (
  refused: NonNullable<KnipAnswer["refused"]>,
  hints: KnipAnswer["hints"] = [],
): KnipAnswer => ({
  tool: "knip",
  command: "init",
  ok: false,
  refused,
  ...EMPTY,
  hints,
});

describe("renderKnipAnswer", () => {
  test("writes the line of a baseline written, its entries counted", () => {
    expect(renderKnipAnswer(written(12))).toBe(
      "✓ wrote knip-baseline.json: 12 entries, each with the reason `debt`",
    );
    expect(renderKnipAnswer(written(1))).toBe(
      "✓ wrote knip-baseline.json: 1 entry, each with the reason `debt`",
    );
  });

  test("writes nothing on stdout for a refused run", () => {
    expect(renderKnipAnswer(refusedFor({ reason: "baseline-exists", message: "exists" }))).toBe("");
  });
});

describe("knipRefusalNote", () => {
  test("is the refusal's sentence", () => {
    expect(knipRefusalNote(refusedFor({ reason: "not-json", message: "stdin is not JSON" }))).toBe(
      "✗ stdin is not JSON",
    );
  });

  test("lists a hint refusal's hints in aligned rows, then what to fix", () => {
    const answer = refusedFor(
      { reason: "config-hints", message: "Knip gave a configuration hint." },
      [
        { type: "entry-empty", identifier: "src/nope.ts" },
        { type: "entry-redundant", identifier: "src/index.ts" },
      ],
    );
    expect(knipRefusalNote(answer)).toBe(
      [
        "✗ Knip gave a configuration hint.",
        "  entry-empty      src/nope.ts",
        "  entry-redundant  src/index.ts",
        "  Fix Knip's configuration, then run `holdline knip init` again.",
      ].join("\n"),
    );
  });

  test("is nothing for a run that was not refused", () => {
    expect(knipRefusalNote(written(0))).toBe("");
  });
});
