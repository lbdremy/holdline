import { afterEach, describe, expect, test } from "vitest";
import { scratchCut } from "./scratchRelease.js";

type Scratch = ReturnType<typeof scratchCut>;

const NOTES = "docs/releases/0.2.0.md";
const READY = "✓ on main, clean, level with origin/main; v0.2.0 is not tagged; tags can be signed";

const made: Scratch[] = [];

afterEach(() => {
  for (const scratch of made.splice(0)) {
    scratch.remove();
  }
});

/** A scratch repository ready to cut, removed after the test. */
function ready(options?: Parameters<typeof scratchCut>[0]): Scratch {
  const scratch = scratchCut(options);
  made.push(scratch);
  return scratch;
}

describe("a cut that refuses", () => {
  test.each([
    {
      state: "off main",
      arrange: (scratch: Scratch): void => {
        scratch.git(["switch", "--quiet", "-c", "other"]);
      },
      line: "✗ HEAD is on other, not on main: cut from main",
    },
    {
      state: "with an uncommitted change",
      arrange: (scratch: Scratch): void => {
        scratch.write({ "README.md": "# changed\n" });
      },
      line: "✗ uncommitted changes (README.md): commit or discard them first",
    },
    {
      state: "one commit behind origin/main",
      arrange: (scratch: Scratch): void => {
        scratch.elsewhere(["commit", "--quiet", "--allow-empty", "-m", "elsewhere"]);
        scratch.elsewhere(["push", "--quiet", "origin", "main"]);
        scratch.git(["fetch", "--quiet", "origin"]);
      },
      line: "✗ main is not level with origin/main (0 ahead, 1 behind): bring it level first",
    },
    {
      state: "with v0.2.0 tagged locally",
      arrange: (scratch: Scratch): void => {
        scratch.tag("v0.2.0");
      },
      line: "✗ v0.2.0 is already tagged locally",
    },
    {
      state: "with v0.2.0 tagged only on origin",
      arrange: (scratch: Scratch): void => {
        scratch.elsewhere(["tag", "v0.2.0"]);
        scratch.elsewhere(["push", "--quiet", "origin", "v0.2.0"]);
      },
      line: "✗ v0.2.0 is already tagged on origin",
    },
  ])("$state exits 1 naming it, and changes nothing", ({ arrange, line }) => {
    const scratch = ready();
    arrange(scratch);
    const before = scratch.state();
    const { code, out, err } = scratch.cut();
    expect({ code, out, err, after: scratch.state() }).toStrictEqual({
      code: 1,
      out: [],
      err: [line],
      after: before,
    });
  });

  test("where git cannot sign exits 1 naming it, and changes nothing", () => {
    const scratch = ready({ canSign: false });
    const before = scratch.state();
    const { code, out, err } = scratch.cut();
    expect({ code, out, err: err.length, after: scratch.state() }).toStrictEqual({
      code: 1,
      out: [],
      err: 1,
      after: before,
    });
    expect(err.join("\n")).toMatch(/^✗ git cannot sign a tag: \S/u);
  });

  test.each([
    {
      notes: "holding only their title",
      arrange: (scratch: Scratch): void => {
        scratch.write({ [NOTES]: "# holdline 0.2.0\n\n" });
      },
      line: "✗ docs/releases/0.2.0.md holds only its title: write what 0.2.0 changes for a user",
    },
    {
      notes: "missing",
      arrange: (scratch: Scratch): void => {
        scratch.git(["rm", "--quiet", NOTES]);
      },
      line: "✗ docs/releases/0.2.0.md is missing: write what 0.2.0 changes for a user",
    },
  ])("with notes $notes exits 1 naming them, and changes nothing", ({ arrange, line }) => {
    const scratch = ready();
    arrange(scratch);
    scratch.commit("arranged");
    scratch.git(["push", "--quiet", "origin", "main"]);
    const before = scratch.state();
    const { code, out, err } = scratch.cut();
    expect({ code, out, err, after: scratch.state() }).toStrictEqual({
      code: 1,
      out: [READY],
      err: [line],
      after: before,
    });
  });
});
