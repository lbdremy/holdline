import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";

// The code scan run on scratch trees, under the system bash and grep: BSD grep on macOS, GNU grep on CI's
// runner. The fixture lines may be written here as they are, the root being outside what the scan reads.

// The folder's path, its URL's escapes undone so that a checkout under a space or a non-ASCII
// name still resolves.
const SCRIPTS = decodeURIComponent(new URL("scripts/security/", import.meta.url).pathname);

const DYNAMIC = "Dynamic code execution (eval / new Function)";
const SHELL = "spawn/exec with shell:true";

interface Finding {
  readonly title: string;
  readonly detail: string;
}

interface Run {
  readonly status: number | null;
  readonly findings: readonly Finding[];
}

/** A line of findings.jsonl, read for its title and detail; a line without them is an error. */
function decodeFinding(line: string): Finding {
  const value: unknown = JSON.parse(line);
  if (typeof value !== "object" || value === null || !("title" in value) || !("detail" in value)) {
    throw new TypeError(`not a finding: ${line}`);
  }
  const { title, detail } = value;
  if (typeof title !== "string" || typeof detail !== "string") {
    throw new TypeError(`not a finding: ${line}`);
  }
  return { title, detail };
}

let trees: string[] = [];

afterEach(() => {
  for (const tree of trees) {
    rmSync(tree, { recursive: true, force: true });
  }
  trees = [];
});

/** Copies the scan into a scratch tree holding `files` under `dir` (src/ by default), and runs it
 *  there. The tree has no tests/ folder, and no src/ when `dir` is another. */
const scan = (files: Readonly<Record<string, readonly string[]>>, dir = "src"): Run => {
  const tree = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-code-scan-")));
  trees.push(tree);
  mkdirSync(path.join(tree, "scripts", "security"), { recursive: true });
  mkdirSync(path.join(tree, dir), { recursive: true });
  for (const script of ["code-scan.sh", "lib.sh"]) {
    copyFileSync(path.join(SCRIPTS, script), path.join(tree, "scripts", "security", script));
  }
  for (const [name, lines] of Object.entries(files)) {
    writeFileSync(path.join(tree, dir, name), `${lines.join("\n")}\n`);
  }
  const out = path.join(tree, "out");
  const jsonl = path.join(out, "findings.jsonl");
  const ran = spawnSync("/bin/bash", [path.join(tree, "scripts", "security", "code-scan.sh")], {
    cwd: tree,
    env: { PATH: "/usr/bin:/bin", NO_COLOR: "1", AUDIT_OUT_DIR: out, AUDIT_JSONL: jsonl },
    encoding: "utf8",
  });
  const findings = existsSync(jsonl)
    ? readFileSync(jsonl, "utf8")
        .split("\n")
        .filter((line) => line !== "")
        .map((line) => decodeFinding(line))
    : [];
  return { status: ran.status, findings };
};

/** The sorted `<file>:<line>` of the findings titled `title`: grep's traversal order differs between systems. */
function places({ findings }: Run, title: string): readonly string[] {
  const found = findings
    .filter((finding) => finding.title === title)
    .map((finding) => finding.detail.split(":", 2).join(":"));
  found.sort((left, right) => left.localeCompare(right));
  return found;
}

describe("scripts/security/code-scan.sh", () => {
  test("flags eval and new Function, and neither a method nor a longer name", () => {
    const run = scan({
      "dynamic.ts": ['eval("1")', '  new Function("")', "x.eval(1)", "retrieval(1)"],
    });

    expect(places(run, DYNAMIC)).toStrictEqual(["src/dynamic.ts:1", "src/dynamic.ts:2"]);
    expect(run.status).toBe(2);
  });

  test("flags eval( by the character before it", () => {
    const run = scan({
      "before.ts": [
        'eval("1")',
        '    eval("1")',
        'run(eval("1"))',
        '_eval("1")',
        'aeval("1")',
        'x.eval("1")',
      ],
    });

    expect(places(run, DYNAMIC)).toStrictEqual([
      "src/before.ts:1",
      "src/before.ts:2",
      "src/before.ts:3",
    ]);
  });

  test.each([
    ["spaces", "shell:  true"],
    ["a tab", "shell:\ttrue"],
  ])("flags shell: true with %s before true", (_, line) => {
    const run = scan({ "shell.ts": [line] });

    expect(places(run, SHELL)).toStrictEqual(["src/shell.ts:1"]);
    expect(run.findings).toHaveLength(1);
    expect(run.status).toBe(2);
  });

  test("reads the scan folders that exist, and still reports when another is missing", () => {
    const run = scan({ "found.ts": ['eval("1")'] }, "tests");
    expect(places(run, DYNAMIC)).toStrictEqual(["tests/found.ts:1"]);
    expect(run.status).not.toBe(0);
  });

  test("finds nothing in a clean tree", () => {
    const run = scan({ "clean.ts": ["export const one = 1;"] });

    expect(run.findings).toStrictEqual([]);
    expect(run.status).toBe(0);
  });
});
