// `pnpm wire:type-escapes`: turns the type-escapes plugin on in the `.oxlintrc.json` of the working
// directory (pnpm sets it to holdline's root), then has `holdline oxlint raise`, run from source,
// write what the code still has into oxlint-baseline.json. The maintainer runs it once: it takes no
// argument, runs no git command, and commits nothing.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { wire, wiringOf } from "../../../adapters/engines/testing/oxlintConfig.js";
import type { Wiring } from "../../../adapters/engines/testing/oxlintConfig.js";

const CONFIG = ".oxlintrc.json";

/** The checkout this script is in: its Oxlint, its holdline from source and its tsx. */
const CHECKOUT = new URL("../../../../", import.meta.url);
const OXLINT = fileURLToPath(new URL("node_modules/.bin/oxlint", CHECKOUT));
const MAIN = fileURLToPath(new URL("src/cli/main.ts", CHECKOUT));
const TSX = import.meta.resolve("tsx");

/** The arguments of `pnpm lint:prune`'s Oxlint run. */
const LINT = [
  "--type-aware",
  "--report-unused-disable-directives-severity=error",
  "-f",
  "json",
  ".",
];

/** More than any report holdline's code gives. */
const MAX_REPORT = 67_108_864;

const REFUSED = 2;

const out = (text: string): void => {
  process.stdout.write(`${text}\n`);
};

const err = (text: string): void => {
  process.stderr.write(`${text}\n`);
};

const indented = (lines: readonly string[]): string =>
  lines.map((line) => `    ${line}`).join("\n");

function refusePartial({ present, missing }: Extract<Wiring, { readonly kind: "partial" }>): void {
  err(
    [
      `✗ ${CONFIG} holds part of the type-escapes wiring`,
      "  there:",
      indented(present),
      "  missing:",
      missing.length === 0
        ? indented(["nothing: an override above turns a type-escapes rule off"])
        : indented(missing),
      "  Complete or remove the hand edit, then run `pnpm wire:type-escapes` again. Nothing was changed.",
    ].join("\n"),
  );
}

/** What raise ended with: its exit code, `null` when a signal ended it. Its output is forwarded, and
 *  Oxlint's errors with it when raise refused the report. */
function raise(): number | null {
  const lint = spawnSync(OXLINT, LINT, { encoding: "utf8", maxBuffer: MAX_REPORT });
  if (lint.error !== undefined) {
    err(`✗ Oxlint did not run: ${lint.error.message}`);
    return REFUSED;
  }
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    ["--import", TSX, MAIN, "oxlint", "raise"],
    { encoding: "utf8", input: lint.stdout, maxBuffer: MAX_REPORT },
  );
  process.stdout.write(stdout);
  if (status !== 0 && status !== 1) {
    process.stderr.write(lint.stderr);
  }
  process.stderr.write(stderr);
  return status;
}

/** The configuration's text, and what puts its bytes back as they were. */
interface Config {
  readonly text: string;
  readonly restore: () => void;
}

function readConfig(): Config {
  const original = readFileSync(CONFIG);
  return {
    text: original.toString("utf8"),
    restore: (): void => {
      writeFileSync(CONFIG, original);
    },
  };
}

/** Writes the wiring, raises, and answers the exit code. Raise's 0 and 1 mean it wrote the
 *  baseline; on any other end it wrote nothing, and the configuration is put back byte for byte. */
function turnOn({ text, restore }: Config): number {
  writeFileSync(CONFIG, wire(text));
  out(`✓ ${CONFIG}: the type-escapes plugin on, its four rules as errors, off on the samples`);
  const status = raise();
  if (status === 0 || status === 1) {
    out(
      `Read each entry, give a reason where \`debt\` is not the truth, then format and commit ${CONFIG} and oxlint-baseline.json. Nothing was committed.`,
    );
    return status;
  }
  restore();
  err(`✗ raise wrote nothing: ${CONFIG} is put back as it was.`);
  return status ?? REFUSED;
}

function refuseUnreadable(why: string): number {
  err(`✗ ${CONFIG} cannot be read: ${why}`);
  return REFUSED;
}

function run(): number {
  let config: Config;
  try {
    config = readConfig();
  } catch (error) {
    return refuseUnreadable(error instanceof Error ? error.message : String(error));
  }
  const wiring = wiringOf(config.text);
  if (wiring.kind === "unreadable") {
    return refuseUnreadable(wiring.message);
  }
  if (wiring.kind === "partial") {
    refusePartial(wiring);
    return REFUSED;
  }
  if (wiring.kind === "wired") {
    out(`✓ already wired: ${CONFIG} loads the type-escapes plugin; nothing changed`);
    return 0;
  }
  return turnOn(config);
}

process.exitCode = run();
