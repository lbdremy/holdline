// The text of an answer: its columns aligned on the widest cell.
import { expect, test } from "vitest";
import { renderAnswer } from "./oxlint.render.js";

test("aligns the columns of the lines under a heading", () => {
  expect(
    renderAnswer(
      {
        tool: "oxlint",
        command: "init",
        ok: false,
        past: [],
        stale: [],
        unreasoned: [],
        ruleless: [
          { file: "a.ts", line: 3, directive: "eslint-disable" },
          { file: "src/long.ts", line: 14, directive: "oxlint-disable-next-line" },
        ],
      },
      "oxlint-baseline.json",
    ),
  ).toBe(
    [
      "✗ a directive that names no rule",
      "  a.ts:3          eslint-disable",
      "  src/long.ts:14  oxlint-disable-next-line",
    ].join("\n"),
  );
});
