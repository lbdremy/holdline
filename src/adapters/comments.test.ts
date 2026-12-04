// The comments oxc-parser reads, each with the line it starts on, in TypeScript, TSX and JavaScript
// files; a file without `lint-disable` is not parsed.
import { Effect } from "effect";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { readComments } from "./engines/comments.js";
import { fixtureRepository } from "./testing/fixtureRepository.js";
import type { FixtureRepository } from "./testing/fixtureRepository.js";

let repository: FixtureRepository;

beforeEach(() => {
  repository = fixtureRepository();
});

afterEach(() => {
  repository.remove();
});

/** The comments read from `file`, holding `text`. */
function commentsOf(file: string, text: string): unknown {
  repository.write({ [file]: text });
  const [read] = Effect.runSync(readComments([file], repository.dir));
  return read?.comments;
}

describe("readComments", () => {
  test("reads a .ts file's line and block comments with their start line", () => {
    const text = [
      "const a: number = 1; // first",
      "",
      "/* second,",
      "   on two lines */",
      "export const b = a; // oxlint-disable-line no-console",
    ].join("\n");
    expect(commentsOf("src/a.ts", text)).toStrictEqual([
      { value: " first", line: 1 },
      { value: " second,\n   on two lines ", line: 3 },
      { value: " oxlint-disable-line no-console", line: 5 },
    ]);
  });

  test("reads a .tsx file, a comment inside JSX included", () => {
    const text = [
      "// oxlint-disable-next-line no-console",
      "export const A = (): unknown => (",
      "  <div>",
      "    {/* eslint-disable-next-line no-alert */}",
      "  </div>",
      ");",
    ].join("\n");
    expect(commentsOf("src/a.tsx", text)).toStrictEqual([
      { value: " oxlint-disable-next-line no-console", line: 1 },
      { value: " eslint-disable-next-line no-alert ", line: 4 },
    ]);
  });

  test("reads a .js file", () => {
    expect(commentsOf("a.js", "/* eslint-disable */\nmodule.exports = 1;\n")).toStrictEqual([
      { value: " eslint-disable ", line: 1 },
    ]);
  });

  test("counts lines in UTF-16 indexes, after text that is not ASCII", () => {
    // 40 CJK characters are 80 bytes more in UTF-8 than in UTF-16: an offset in bytes would land
    // past the directive's line, which is shorter, and on a later one.
    const text = [
      `const s = '${"中".repeat(40)}';`,
      "// oxlint-disable-next-line no-console",
      "console.log(s);",
      "export const a = 1;",
      "export const b = 2;",
      "export const c = 3; // é 🎉",
      "",
    ].join("\n");
    expect(commentsOf("a.ts", text)).toStrictEqual([
      { value: " oxlint-disable-next-line no-console", line: 2 },
      { value: " é 🎉", line: 6 },
    ]);
  });

  test("reads no comment in a string", () => {
    expect(commentsOf("a.ts", "const s = '// oxlint-disable';\n")).toStrictEqual([]);
  });

  test("reads each file in the folder, and parses only those holding lint-disable", () => {
    repository.write({
      "a.ts": "// eslint-disable-next-line no-console\nconsole.log(1);\n",
      "b.ts": "// a comment\n",
    });
    expect(Effect.runSync(readComments(["a.ts", "b.ts"], repository.dir))).toStrictEqual([
      { file: "a.ts", comments: [{ value: " eslint-disable-next-line no-console", line: 1 }] },
      { file: "b.ts", comments: [] },
    ]);
  });
});
