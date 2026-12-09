// holdline run as a person runs it: a child process on src/cli/main.ts, through tsx, from the
// repository's root, its exit code, stdout and stderr the real ones. The generated files it
// answers for, holdline.usage.kdl and docs/cli/reference.md, are held fresh here.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as Schema from "effect/Schema";
import { afterAll, describe, expect, test } from "vitest";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const MAIN = fileURLToPath(new URL("main.ts", import.meta.url));

/** How long one call may run: a tsx start takes about half a second. */
const CALL_TIMEOUT_MS = 30_000;

/** What a call of holdline ended with. `code` is `null` when a signal ended it. */
interface Ran {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** Runs holdline from source with `args`, `input` on its stdin, from the repository's root. */
function runHoldline(args: readonly string[], input = ""): Ran {
  const result = spawnSync(process.execPath, ["--import", "tsx", MAIN, ...args], {
    cwd: ROOT,
    encoding: "utf8",
    input,
    timeout: CALL_TIMEOUT_MS,
  });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

const readRootFile = (file: string): string => readFileSync(path.join(ROOT, file), "utf8");

const PackageScripts = Schema.Struct({
  scripts: Schema.Record(Schema.String, Schema.String),
});

/** The scripts of holdline's package.json. */
const scripts = Schema.decodeUnknownSync(PackageScripts)(
  JSON.parse(readRootFile("package.json")),
).scripts;

/** A committed file a script generates: its path from the root, and the command that writes it. */
interface Generated {
  readonly file: string;
  readonly regenerate: string;
}

const USAGE_SPEC: Generated = { file: "holdline.usage.kdl", regenerate: "pnpm gen:usage-spec" };
const REFERENCE: Generated = { file: "docs/cli/reference.md", regenerate: "pnpm gen:reference" };

/**
 * Why a committed generated file is stale: `undefined` when it holds what its generator writes,
 * else the sentence naming the file and the command that regenerates it.
 */
function staleness(generated: Generated, committed: string, fresh: string): string | undefined {
  return committed === fresh
    ? undefined
    : `${generated.file} is stale: run ${generated.regenerate}`;
}

/** The usage spec's comment lines and the empty line after them; the spec itself below. */
const HEADER = /^(?:\/\/[^\n]*\n)+\n/u;

/** The committed usage spec, split into its header and its body. */
function committedUsageSpec(): { readonly header: string; readonly body: string } {
  const text = readRootFile(USAGE_SPEC.file);
  const header = HEADER.exec(text)?.[0] ?? "";
  return { header, body: text.slice(header.length) };
}

/** The `usage` CLI's arguments that write the reference from the committed spec into `out`. */
const referenceArguments = (out: string): readonly string[] => [
  "generate",
  "markdown",
  "-f",
  USAGE_SPEC.file,
  "--out-file",
  out,
];

const scratch = mkdtempSync(path.join(tmpdir(), "holdline-reference-"));
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

/** The reference the `usage` CLI writes from the committed spec, into a scratch file. */
function generatedReference(): string {
  const out = path.join(scratch, "reference.md");
  const result = spawnSync("usage", referenceArguments(out), {
    cwd: ROOT,
    encoding: "utf8",
    timeout: CALL_TIMEOUT_MS,
  });
  if (result.status !== 0) {
    throw new Error(`usage generate markdown failed: ${result.stderr}`);
  }
  return readFileSync(out, "utf8");
}

const PackageVersion = Schema.Struct({ version: Schema.String });

/** The version of holdline's package.json. */
const { version } = Schema.decodeUnknownSync(PackageVersion)(
  JSON.parse(readRootFile("package.json")),
);

const Refused = Schema.Struct({
  kind: Schema.String,
  source: Schema.String,
  path: Schema.Array(Schema.String),
  exit: Schema.Number,
});

const Catalogue = Schema.Struct({
  program: Schema.String,
  version: Schema.String,
  exits: Schema.Record(Schema.String, Schema.Number),
  messages: Schema.Record(Schema.String, Schema.Unknown),
});

describe("holdline's program", () => {
  test("prints package.json's version for --version and exits 0", () => {
    // The version is package.json's, whatever it is: a release bumps it without touching this test.
    expect(version).toMatch(/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u);
    expect(runHoldline(["--version"])).toStrictEqual({
      code: 0,
      stdout: `${version}\n`,
      stderr: "",
    });
  });

  test("prints the root help on stdout for --help and exits 0", () => {
    const ran = runHoldline(["--help"]);
    expect(ran.code).toBe(0);
    expect(ran.stderr).toBe("");
    expect(ran.stdout).toContain("Usage: holdline");
    expect(ran.stdout).toContain("--usage");
    expect(ran.stdout).toContain("--json-schema");
  });

  test("prints the root help on stderr with no argument and exits 64", () => {
    const ran = runHoldline([]);
    expect(ran.code).toBe(64);
    expect(ran.stdout).toBe("");
    expect(ran.stderr).toContain("Usage: holdline");
    expect(ran.stderr).toContain("--json-schema");
  });

  // `--usage` beside any other word is the runner's to refuse, as any undeclared word is.
  test.each([
    { args: ["frobnicate"], named: "frobnicate" },
    { args: ["--colour"], named: "--colour" },
    { args: ["frobnicate", "--usage"], named: "frobnicate" },
    { args: ["--usage", "--colour"], named: "--usage is answered alone" },
    { args: ["--usage", "--json"], named: "--usage is answered alone" },
    { args: ["--", "--usage"], named: "'--'" },
    { args: ["--usage-format", "json"], named: "--usage-format is given without --usage" },
    { args: ["--usage", "--usage-format", "yaml"], named: "--usage-format yaml" },
  ])("refuses $args with 64, naming $named", ({ args, named }) => {
    const ran = runHoldline(args);
    expect(ran.code).toBe(64);
    expect(ran.stdout).toBe("");
    expect(ran.stderr).toContain(named);
  });

  test("writes one refused line on stderr for a refused call under --json", () => {
    const ran = runHoldline(["frobnicate", "--json"]);
    expect(ran.code).toBe(64);
    expect(ran.stdout).toBe("");
    const lines = ran.stderr.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe("");
    expect(Schema.decodeUnknownSync(Refused)(JSON.parse(ran.stderr))).toStrictEqual({
      kind: "refused",
      source: "command",
      path: ["frobnicate"],
      exit: 64,
    });
  });

  test("prints the catalogue for --json-schema and exits 0", () => {
    const ran = runHoldline(["--json-schema"]);
    expect(ran.code).toBe(0);
    expect(ran.stderr).toBe("");
    const catalogue = Schema.decodeUnknownSync(Catalogue)(JSON.parse(ran.stdout));
    expect(catalogue.program).toBe("holdline");
    expect(catalogue.version).toBe(version);
    expect(catalogue.exits).toStrictEqual({ refused: 64, defect: 70 });
    expect(new Set(Object.keys(catalogue.messages))).toStrictEqual(
      new Set(["note", "written", "error", "refused", "defect"]),
    );
  });
});

/** A line of a stack trace, or of an error Node reports as uncaught. */
const STACK_TRACE = /^\s*at |Error:/mu;

describe("a reader that stops early", () => {
  test("ends holdline --usage quietly when stdout is closed before it writes", async () => {
    const child = spawn(process.execPath, ["--import", "tsx", MAIN, "--usage"], {
      cwd: ROOT,
      stdio: ["ignore", "pipe", "pipe"],
      timeout: CALL_TIMEOUT_MS,
    });
    // Closed at once, long before tsx has started the program.
    child.stdout.destroy();
    let stderr = "";
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      stderr += chunk;
    });
    await new Promise<void>((resolve) => {
      child.once("close", () => {
        resolve();
      });
    });
    expect(stderr).not.toMatch(STACK_TRACE);
    expect(child.exitCode).toBe(0);
  });

  test("gives head -1 the usage spec's first line, with no stack trace", () => {
    const result = spawnSync(
      "sh",
      ["-c", '"$0" --import tsx "$1" --usage | head -1', process.execPath, MAIN],
      { cwd: ROOT, encoding: "utf8", timeout: CALL_TIMEOUT_MS },
    );
    const [first] = committedUsageSpec().body.split("\n");
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`${first}\n`);
    expect(result.stderr).not.toMatch(STACK_TRACE);
  });
});

describe("the usage spec, holdline.usage.kdl", () => {
  test("is what holdline --usage prints, below its header", () => {
    const ran = runHoldline(["--usage"]);
    expect(ran.code).toBe(0);
    expect(ran.stderr).toBe("");
    expect(staleness(USAGE_SPEC, committedUsageSpec().body, ran.stdout)).toBeUndefined();
  });

  test("has a header that names the command regenerating it", () => {
    const { header } = committedUsageSpec();
    expect(header).toMatch(/^\/\/ Generated from .+ — do not edit by hand\.\n/u);
    expect(header).toContain(`// Regenerate with: ${USAGE_SPEC.regenerate}\n`);
  });

  test("is written by gen:usage-spec: its header, an empty line, then holdline --usage", () => {
    const headerLines = committedUsageSpec().header.trimEnd().split("\n");
    for (const line of headerLines) {
      expect(scripts["gen:usage-spec"]).toContain(`echo '${line}'`);
    }
    expect(scripts["gen:usage-spec"]).toContain(
      `tsx src/cli/main.ts --usage) > ${USAGE_SPEC.file}`,
    );
  });
});

describe("the command reference, docs/cli/reference.md", () => {
  test("is generated by gen:reference with the arguments this test uses", () => {
    expect(scripts["gen:reference"]).toBe(`usage ${referenceArguments(REFERENCE.file).join(" ")}`);
  });

  test("is what the usage CLI writes from the committed usage spec", () => {
    expect(
      staleness(REFERENCE, readRootFile(REFERENCE.file), generatedReference()),
    ).toBeUndefined();
  });
});

describe("a stale generated file", () => {
  test("fails naming the file and the command that regenerates it", () => {
    const { body } = committedUsageSpec();
    expect(staleness(USAGE_SPEC, body, `${body}flag --colour\n`)).toBe(
      "holdline.usage.kdl is stale: run pnpm gen:usage-spec",
    );
    const reference = readRootFile(REFERENCE.file);
    expect(staleness(REFERENCE, `${reference}\n`, reference)).toBe(
      "docs/cli/reference.md is stale: run pnpm gen:reference",
    );
  });
});

const UsageJson = Schema.Struct({ bin: Schema.String });

describe("holdline --usage --usage-format json", () => {
  test.each([
    { args: ["--usage", "--usage-format", "json"] },
    { args: ["--usage", "--usage-format=json"] },
    { args: ["--usage-format", "json", "--usage"] },
  ])("answers the usage CLI's JSON for $args, naming the program holdline", ({ args }) => {
    const ran = runHoldline(args);
    expect(ran.code).toBe(0);
    expect(Schema.decodeUnknownSync(UsageJson)(JSON.parse(ran.stdout)).bin).toBe("holdline");
  });
});
