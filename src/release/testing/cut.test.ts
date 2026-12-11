import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { digestOf } from "../../contracts/testing/history.js";
import { releaseChecks } from "./cut.js";
import {
  READY_FORMATS,
  READY_LOCK,
  READY_MODULE,
  READY_NOTES,
  fakeCheck,
  generatedFiles,
  scratchCut,
} from "./scratchRelease.js";

type Scratch = ReturnType<typeof scratchCut>;

const URL_020 = "https://unpkg.com/@lbdremy/holdline@0.2.0/json/oxlint-baseline.schema.json";
const NOTES = "docs/releases/0.2.0.md";
const AS_IT_WAS = "nothing committed, tagged or pushed; the working tree is as it was";

const made: Scratch[] = [];

afterEach(() => {
  for (const scratch of made.splice(0)) {
    scratch.remove();
  }
});

/** A scratch repository ready to cut, removed after the test. */
function ready(): Scratch {
  const scratch = scratchCut();
  made.push(scratch);
  return scratch;
}

/** The text of each of `files` in the commit `ref` of `origin`. */
function filesAt(
  scratch: Scratch,
  ref: string,
  files: readonly string[],
): Readonly<Record<string, string>> {
  return Object.fromEntries(
    files.map((file) => [file, scratch.inOrigin(["show", `${ref}:${file}`])]),
  );
}

describe("a cut", () => {
  test("pushes release: 0.2.0, tagged v0.2.0 and signed, then release: open 0.3.0", () => {
    const scratch = ready();
    expect(scratch.cut()).toStrictEqual({
      code: 0,
      out: [
        "✓ on main, clean, level with origin/main; v0.2.0 is not tagged; tags can be signed",
        "✓ notes: docs/releases/0.2.0.md",
        "✓ froze oxlint-baseline 0.2.0 in history.lock.json",
        "✓ regenerated json/, holdline.usage.kdl, docs/cli/reference.md",
        "✓ preflight v0.2.0, check:full, audit:security, site:build, build, package verification",
        '✓ committed "release: 0.2.0", tagged v0.2.0 (signed)',
        "✓ pushed main and v0.2.0: the release workflow publishes 0.2.0",
        "✓ opened 0.3.0: package.json, docs/releases/0.3.0.md",
        "✓ pushed main",
      ],
      err: [],
    });
    expect(scratch.inOrigin(["log", "--format=%s", "main"])).toBe(
      "release: open 0.3.0\nrelease: 0.2.0\nready\n",
    );
    expect(scratch.inOrigin(["rev-parse", "v0.2.0^{commit}"])).toBe(
      scratch.inOrigin(["rev-parse", "main~1"]),
    );
    expect(scratch.inOrigin(["cat-file", "tag", "v0.2.0"])).toMatch(
      /\n\nholdline 0\.2\.0\n-----BEGIN SSH SIGNATURE-----\n/u,
    );
    expect(() => scratch.git(["tag", "--verify", "v0.2.0"])).not.toThrow();
    expect(scratch.snapshot().status).toBe("");
  });

  test("commits the frozen lock, the completed notes and the generated files", () => {
    const scratch = ready();
    scratch.cut();
    const locked = `"${digestOf("oxlint-baseline")}"`;
    const generated = generatedFiles("0.2.0");
    const files = ["history.lock.json", NOTES, ...Object.keys(generated)];
    expect(filesAt(scratch, "v0.2.0", files)).toStrictEqual({
      "history.lock.json": READY_LOCK.replace(
        locked,
        `${locked},\n      "0.2.0": "${digestOf(READY_MODULE)}"`,
      ),
      [NOTES]: `${READY_NOTES}\n## Formats\n\n- \`oxlint-baseline\` is stamped 0.2.0: ${URL_020}. A file stamped 0.1.0 is still read, upgraded in memory; a holdline before 0.2.0 refuses a file stamped 0.2.0.\n`,
      ...generated,
    });
  });

  test("opens 0.3.0 in the commit after the release, with only the title of its notes", () => {
    const scratch = ready();
    scratch.cut();
    expect(scratch.inOrigin(["diff", "--name-only", "main~1", "main"])).toBe(
      [
        "docs/cli/reference.md",
        "docs/releases/0.3.0.md",
        "holdline.usage.kdl",
        "json/oxlint-baseline.schema.json",
        "package.json",
        "",
      ].join("\n"),
    );
    const generated = generatedFiles("0.3.0");
    const files = ["package.json", "docs/releases/0.3.0.md", ...Object.keys(generated)];
    expect(filesAt(scratch, "main", files)).toStrictEqual({
      "package.json": `{\n  "name": "scratch",\n  "version": "0.3.0"\n}\n`,
      "docs/releases/0.3.0.md": "# holdline 0.3.0\n",
      ...generated,
    });
  });

  test("that freezes nothing keeps the lock and adds no Formats section", () => {
    const scratch = ready();
    const formats = READY_FORMATS.map(({ name }) => ({ name, stamp: "0.1.0" }));
    const { code, out } = scratch.cut({ formats });
    expect({ code, froze: out[2] }).toStrictEqual({
      code: 0,
      froze: "✓ froze nothing: every format is locked",
    });
    expect(filesAt(scratch, "v0.2.0", ["history.lock.json", NOTES])).toStrictEqual({
      "history.lock.json": READY_LOCK,
      [NOTES]: READY_NOTES,
    });
  });
});

describe("the release checks", () => {
  test("are the release workflow's, in its order", () => {
    expect(releaseChecks("0.2.0")).toStrictEqual([
      {
        label: "preflight v0.2.0",
        command: "bash",
        args: ["scripts/release/preflight.sh", "v0.2.0"],
      },
      { label: "pnpm check:full", command: "pnpm", args: ["check:full"] },
      { label: "pnpm audit:security", command: "pnpm", args: ["audit:security"] },
      { label: "pnpm site:build", command: "pnpm", args: ["site:build"] },
      { label: "pnpm build", command: "pnpm", args: ["build"] },
      { label: "package verification", command: "bash", args: ["scripts/package/verify.sh"] },
    ]);
  });

  test("each run, in order, before the release commit exists", () => {
    const scratch = ready();
    const record = path.join(scratch.folder, "checks.txt");
    const start = scratch.git(["rev-parse", "HEAD"]);
    const head =
      'require("node:child_process").execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" })';
    const checks = (version: string): ReturnType<typeof releaseChecks> =>
      releaseChecks(version).map(({ label }) =>
        fakeCheck(
          label,
          `require("node:fs").appendFileSync(${JSON.stringify(record)}, ${JSON.stringify(`${label} `)} + ${head})`,
        ),
      );
    expect(scratch.cut({ checks }).code).toBe(0);
    expect(readFileSync(record, "utf8")).toBe(
      releaseChecks("0.2.0")
        .map(({ label }) => `${label} ${start}`)
        .join(""),
    );
  });

  test("that fails exits 1 naming it, with no new commit, tag or change", () => {
    const scratch = ready();
    const before = scratch.state();
    const checks = (): ReturnType<typeof releaseChecks> => [
      fakeCheck("preflight v0.2.0", ""),
      fakeCheck("pnpm knip", 'console.error("an unused export"); process.exit(1)'),
      fakeCheck("pnpm build", "process.exit(2)"),
    ];
    const { code, out, err } = scratch.cut({ checks });
    expect({ code, out: out.slice(2), err, after: scratch.state() }).toStrictEqual({
      code: 1,
      out: [
        "✓ froze oxlint-baseline 0.2.0 in history.lock.json",
        "✓ regenerated json/, holdline.usage.kdl, docs/cli/reference.md",
      ],
      err: ["an unused export", `✗ pnpm knip failed (output above): ${AS_IT_WAS}`],
      after: before,
    });
  });

  test("that changes a file the cut did not write fails the cut and rolls it back", () => {
    const scratch = ready();
    const before = scratch.state();
    const edit = fakeCheck(
      "pnpm build",
      String.raw`require("node:fs").writeFileSync("README.md", "# changed\n")`,
    );
    const { code, err } = scratch.cut({ checks: () => [edit] });
    expect({ code, err, after: scratch.state() }).toStrictEqual({
      code: 1,
      err: [
        "changed outside the cut's files: README.md",
        `✗ the commit "release: 0.2.0" failed (output above): ${AS_IT_WAS}`,
      ],
      after: before,
    });
  });

  test("that stages a file the cut did not write fails the cut and rolls it back", () => {
    const scratch = ready();
    const before = scratch.state();
    const stage = fakeCheck(
      "pnpm build",
      String.raw`const { writeFileSync } = require("node:fs");
writeFileSync("README.md", "# changed\n");
writeFileSync("extra.txt", "staged\n");
require("node:child_process").execFileSync("git", ["add", "README.md", "extra.txt"]);`,
    );
    const { code, err } = scratch.cut({ checks: () => [stage] });
    expect({ code, err, after: scratch.state() }).toStrictEqual({
      code: 1,
      err: [
        "changed outside the cut's files: README.md, extra.txt",
        `✗ the commit "release: 0.2.0" failed (output above): ${AS_IT_WAS}`,
      ],
      after: before,
    });
  });
});

describe("a refused push", () => {
  test("of the release lands nothing on origin and rolls the local commit and tag back", () => {
    const scratch = ready();
    scratch.refuse("every");
    const before = scratch.state();
    const { code, err } = scratch.cut();
    expect({ code, after: scratch.state() }).toStrictEqual({ code: 1, after: before });
    expect(err.at(-1)).toMatch(
      /^✗ the push of main and v0\.2\.0 was refused: .*pre-receive hook declined.*; nothing reached origin$/u,
    );
  });

  test("of the opening says the release is out and how to open the next version", () => {
    const scratch = ready();
    scratch.refuse("untagged");
    const { code, out, err } = scratch.cut();
    expect({ code, out: out.at(-1), err: err.at(-1) }).toStrictEqual({
      code: 1,
      out: "✓ opened 0.3.0: package.json, docs/releases/0.3.0.md",
      err: "✗ the release is out (v0.2.0 is pushed), but 0.3.0 is not opened: open 0.3.0 with `pnpm release:open 0.3.0` and commit it in a pull request",
    });
    expect(scratch.inOrigin(["tag", "--list"])).toBe("v0.2.0\n");
    expect(scratch.inOrigin(["log", "--format=%s", "main"])).toBe("release: 0.2.0\nready\n");
    expect(scratch.git(["log", "--format=%s", "main"])).toBe("release: 0.2.0\nready\n");
    expect(scratch.snapshot().status).toBe("");
  });
});

describe("an opening that fails before its push", () => {
  test("says the release is out and leaves main at the release commit with a clean tree", () => {
    const scratch = ready();
    // The next version's notes, already started: the opening refuses to write them over.
    scratch.write({ "docs/releases/0.3.0.md": "# 0.3.0\n" });
    scratch.git(["add", "docs/releases/0.3.0.md"]);
    scratch.git(["commit", "--quiet", "-m", "next notes"]);
    scratch.git(["push", "--quiet", "origin", "main"]);
    const { code, out, err } = scratch.cut();
    expect({ code, out: out.at(-1), err: err.slice(-3) }).toStrictEqual({
      code: 1,
      out: "✓ pushed main and v0.2.0: the release workflow publishes 0.2.0",
      err: [
        "docs/releases/0.3.0.md already exists",
        "✗ the opening of 0.3.0 failed (output above)",
        "✗ the release is out (v0.2.0 is pushed), but 0.3.0 is not opened: open 0.3.0 with `pnpm release:open 0.3.0` and commit it in a pull request",
      ],
    });
    expect(scratch.inOrigin(["tag", "--list"])).toBe("v0.2.0\n");
    expect(scratch.inOrigin(["log", "-1", "--format=%s", "main"])).toBe("release: 0.2.0\n");
    expect(scratch.git(["rev-parse", "main"])).toBe(scratch.inOrigin(["rev-parse", "main"]));
    expect(scratch.snapshot().status).toBe("");
  });
});
