// The scratch git repositories `pnpm wire:type-escapes` is tested in, never holdline's own: each
// holds a copy of holdline's .oxlintrc.json as it was before the wiring, the plugin's source and the
// samples, and uses holdline's node_modules. holdline's own .oxlintrc.json and oxlint-baseline.json
// are read before a suite and after it.
import { spawnSync } from "node:child_process";
import { cpSync, readFileSync, realpathSync, symlinkSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll } from "vitest";
import { fixtureRepository } from "../../../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../../../adapters/testing/fixtureRepository.js";
import { holdline } from "../../../contracts/holdline.js";
import type { Ran } from "../runHoldline.js";
import { ROOT } from "./samples.js";

const WIRE = path.join(ROOT, "src/cli/testing/typeEscapes/wire.ts");
const TSX = import.meta.resolve("tsx");

/** holdline's configuration before the wiring, byte for byte, which the scratch repositories take
 *  for theirs. Its suffix keeps the formatter off it: as `.jsonc` it would gain trailing commas. */
export const FIXTURE = path.join(ROOT, "src/cli/testing/typeEscapes/unwiredOxlintrc.jsonc.fixture");
export const CONFIG = ".oxlintrc.json";
export const BASELINE = "oxlint-baseline.json";
export const SAMPLES = "src/cli/testing/typeEscapes/samples";
export const EMPTY = holdline.write("oxlint-baseline", { entries: [] });

/** A run lints the repository, type-aware, and runs holdline from source. */
export const SLOW_MS = 120_000;

const repositories: FixtureRepository[] = [];

const ownBytes = (): string =>
  [CONFIG, BASELINE].map((file) => readFileSync(path.join(ROOT, file), "base64")).join("\n");

/** Removes a suite's scratch repositories after it, and fails it if holdline's own configuration or
 *  baseline changed while it ran. Called once at the top of each suite. */
export function holdOwnFiles(): void {
  let before = "";
  beforeAll(() => {
    before = ownBytes();
  });
  afterAll(() => {
    for (const repository of repositories) {
      repository.remove();
    }
    if (ownBytes() !== before) {
      throw new Error(`the tests changed holdline's own ${CONFIG} or ${BASELINE}`);
    }
  });
}

/** Copies `entries` of holdline's checkout, by their path from its root, into the repository. */
export function copyFromRoot(repository: FixtureRepository, entries: readonly string[]): void {
  for (const entry of entries) {
    cpSync(path.join(ROOT, entry), path.join(repository.dir, entry), { recursive: true });
  }
}

/** A scratch repository with an empty baseline and `files`, nothing committed. */
export function scratch(files: Readonly<Record<string, string>> = {}): FixtureRepository {
  const repository = fixtureRepository();
  repositories.push(repository);
  copyFromRoot(repository, ["tsconfig.json", "src/cli/typeEscapes.composition.ts", SAMPLES]);
  cpSync(FIXTURE, path.join(repository.dir, CONFIG));
  symlinkSync(path.join(ROOT, "node_modules"), path.join(repository.dir, "node_modules"));
  repository.write({ ".gitignore": "node_modules\n", [BASELINE]: EMPTY, ...files });
  return repository;
}

/** `wire.ts` run in `dir`, which must be a temporary folder. */
export function wireIn(dir: string): Ran {
  if (!realpathSync(dir).startsWith(`${realpathSync(os.tmpdir())}${path.sep}`)) {
    throw new Error(`the wiring is tested in a temporary folder only, not in ${dir}`);
  }
  const { status, stdout, stderr } = spawnSync(process.execPath, ["--import", TSX, WIRE], {
    cwd: dir,
    encoding: "utf8",
    timeout: SLOW_MS,
  });
  return { code: status, stdout, stderr };
}

/** An entry of an Oxlint baseline. */
interface Entry {
  readonly file: string;
  readonly rule: string;
  readonly kind: string;
  readonly count: number;
  readonly reason: string;
}

/** The entries of the repository's baseline. */
export function entriesIn(repository: FixtureRepository): readonly Entry[] {
  const read = holdline.parse["oxlint-baseline"](repository.read(BASELINE));
  if (!read.ok) {
    throw new Error(read.failure.message);
  }
  return read.value.entries;
}

/** The lines of `before` that `after` does not hold in order, a comma added to them at most. */
export function linesLost(before: string, after: string): readonly string[] {
  const lines = after.split("\n");
  let from = 0;
  return before.split("\n").filter((line) => {
    const found = lines.findIndex(
      (candidate, index) => index >= from && (candidate === line || candidate === `${line},`),
    );
    from = found === -1 ? from : found + 1;
    return found === -1;
  });
}
