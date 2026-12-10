// An opening: setting the version the repository prepares. `package.json` takes it, the notes not
// yet released move under it (or a skeleton is written), and every unreleased stamp follows it, its
// module moved and its format's definition rewritten; what derives from them is then regenerated.
// Every change and every refusal is planned before the first write, so a refused opening changes no
// file. Nothing is committed.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Result } from "effect";
import { compareStamps, isStamp } from "../../contracts/stamp.js";
import { frozenModulePath, readLock } from "../../contracts/testing/history.js";
import { run } from "./run.js";
import type { RunOptions } from "./run.js";
import { highestReleased, nextMinor, readVersion, releasedTags } from "./versions.js";
import type { ReleasedTag } from "./versions.js";

/** A command that regenerates files derived from the version or the formats. */
interface Generator {
  readonly command: string;
  readonly args: readonly string[];
}

/** holdline's generators, in the order they run. */
export const GENERATORS: readonly Generator[] = [
  { command: "pnpm", args: ["gen:json-schemas"] },
  { command: "pnpm", args: ["gen:usage-spec"] },
  { command: "pnpm", args: ["gen:reference"] },
];

/** A written format and its current stamp. */
interface Format {
  readonly name: string;
  readonly stamp: string;
}

/** What an opening is asked for. */
interface OpeningRequest {
  readonly root: string;
  /** The version to open, as given: refused unless it is X.Y.Z. */
  readonly version: string;
  readonly formats: readonly Format[];
  readonly generators: readonly Generator[];
  /** The environment of every process, by default this one's. */
  readonly env?: RunOptions["env"];
  /** The opened version has just been released, or is rehearsed as released, though its tag may not
   *  exist yet: its notes stay where they are. */
  readonly previousReleased?: boolean;
}

/** What an opening is planned from: the request and the repository's state. */
interface OpeningInput extends OpeningRequest {
  readonly lock: { readonly formats: Readonly<Record<string, Readonly<Record<string, string>>>> };
  readonly tags: readonly ReleasedTag[];
  /** The version `package.json` names. */
  readonly current: string;
}

/** Files to write and to remove, by their paths from the root, and the lines that say so. */
interface Change {
  readonly writes: readonly { readonly file: string; readonly text: string }[];
  readonly removes: readonly string[];
  readonly lines: readonly string[];
}

/** An opening ready to apply: nothing to write when the version is already the opened one. */
interface OpeningPlan extends Change {
  readonly root: string;
  readonly version: string;
  readonly generators: readonly Generator[];
  readonly env: RunOptions["env"];
}

/** Where an opening's lines go: each call is one line, without its newline. */
interface Output {
  readonly out: (line: string) => void;
  readonly err: (line: string) => void;
}

function isUnreleased({ lock }: OpeningInput, { name, stamp }: Format): boolean {
  return lock.formats[name]?.[stamp] === undefined;
}

/** Why the requested version cannot be opened, or `null` when it can. */
function versionRefusal(input: OpeningInput): string | null {
  const { version, tags, formats } = input;
  const highest = highestReleased(tags);
  const above = highest === undefined ? "" : `: open a version above ${highest}`;
  if (!isStamp(version)) {
    return `${version} is not X.Y.Z${above}`;
  }
  if (highest !== undefined && compareStamps(version, highest) <= 0) {
    return tags.some((tag) => tag.version === version)
      ? `${version} is released (v${version})${above}`
      : `${version} is not above ${highest}, the highest released version (v${highest})${above}`;
  }
  const pending = formats.filter((format) => isUnreleased(input, format));
  if (version !== input.current && !version.endsWith(".0") && pending.length > 0) {
    const names = pending.map(({ name }) => name).join(", ");
    return `${version} is a patch, and ${names} has an unreleased stamp: a format changes only in a minor or major release; open ${nextMinor(version)}`;
  }
  return null;
}

function textOf(root: string, file: string): string | undefined {
  const absolute = path.join(root, file);
  return existsSync(absolute) ? readFileSync(absolute, "utf8") : undefined;
}

/** `package.json` naming the requested version, its one version line replaced as text. */
function manifestChange({ root, current, version }: OpeningInput): Result.Result<Change, string> {
  const parts = (textOf(root, "package.json") ?? "").split(`"version": "${current}"`);
  if (parts.length !== 2) {
    return Result.fail(`package.json: no single line "version": "${current}" to replace`);
  }
  return Result.succeed({
    writes: [{ file: "package.json", text: parts.join(`"version": "${version}"`) }],
    removes: [],
    lines: [`✓ package.json: ${current} → ${version}`],
  });
}

/** The notes of the requested version: the unreleased ones moved under its title, or a skeleton. */
function notesChange(input: OpeningInput): Result.Result<Change, string> {
  const { root, current, version, tags } = input;
  const source = `docs/releases/${current}.md`;
  const target = `docs/releases/${version}.md`;
  if (textOf(root, target) !== undefined) {
    return Result.fail(`${target} already exists`);
  }
  const released = input.previousReleased === true || tags.some((tag) => tag.version === current);
  const notes = released ? undefined : textOf(root, source);
  const title = `# holdline ${version}`;
  if (notes === undefined) {
    return Result.succeed({
      writes: [{ file: target, text: `${title}\n` }],
      removes: [],
      lines: [`✓ ${target}: ${title}`],
    });
  }
  const [, ...rest] = notes.split("\n");
  return Result.succeed({
    writes: [{ file: target, text: [title, ...rest].join("\n") }],
    removes: [source],
    lines: [`✓ ${source} → ${target}`],
  });
}

/** The definition of a format: `oxlint-baseline` is defined in `src/contracts/oxlintBaseline.ts`. */
function definitionPath(format: string): string {
  const camel = format.replaceAll(/-(?<letter>[a-z0-9])/gu, (_match, letter: string) =>
    letter.toUpperCase(),
  );
  return `src/contracts/${camel}.ts`;
}

/** `text` with every identifier that ends in the suffix of the stamp `from`, as a frozen module
 *  names its shape (`…V020`), given the suffix of `to`. */
function renamed(text: string, from: string, to: string): string {
  const suffix = (stamp: string): string => `V${stamp.replaceAll(".", "")}`;
  const carried = new RegExp(`(?<=[\\w$])${suffix(from)}(?![\\w$])`, "gu");
  return text.replaceAll(carried, suffix(to));
}

/** The move of one unreleased stamp to the requested version: its module, and its definition's one
 *  stamp literal and import. A frozen entry's literal names an older stamp and stays. */
function restamp(
  { root, version }: OpeningInput,
  { name, stamp }: Format,
): Result.Result<Change, string> {
  const source = frozenModulePath(name, stamp);
  const target = frozenModulePath(name, version);
  const definition = definitionPath(name);
  const module = textOf(root, source);
  const text = textOf(root, definition);
  if (module === undefined || text === undefined) {
    return Result.fail(`${name}: ${module === undefined ? source : definition} does not exist`);
  }
  if (textOf(root, target) !== undefined) {
    return Result.fail(`${name}: ${target} already exists`);
  }
  const literal = new RegExp(String.raw`\bstamp: "${stamp.replaceAll(".", String.raw`\.`)}"`, "gu");
  const found = [...text.matchAll(literal)].length;
  if (found !== 1) {
    return Result.fail(`${definition}: ${found} literals stamp: "${stamp}", not exactly one`);
  }
  const specifier = `"./frozen/${name}/v${stamp}.js"`;
  if (!text.includes(specifier)) {
    return Result.fail(`${definition}: it does not import ${specifier}`);
  }
  const rewritten = text
    .replaceAll(literal, `stamp: "${version}"`)
    .replaceAll(specifier, `"./frozen/${name}/v${version}.js"`);
  return Result.succeed({
    writes: [
      { file: target, text: renamed(module, stamp, version) },
      { file: definition, text: renamed(rewritten, stamp, version) },
    ],
    removes: [source],
    lines: [`✓ restamped ${name} ${stamp} → ${version} (${target})`],
  });
}

/** Every change of the opening, or why it is refused. Writes nothing. */
export function planOpening(input: OpeningInput): Result.Result<OpeningPlan, string> {
  const { root, version, current, env, generators } = input;
  const refusal = versionRefusal(input);
  if (refusal !== null) {
    return Result.fail(refusal);
  }
  const plan = { root, version, env };
  if (version === current) {
    const lines = [`✓ ${version} is already opened: nothing changed`];
    return Result.succeed({ ...plan, generators: [], writes: [], removes: [], lines });
  }
  const restamps = input.formats
    .filter((format) => isUnreleased(input, format) && format.stamp !== version)
    .map((format) => restamp(input, format));
  const changes = Result.all([manifestChange(input), notesChange(input), ...restamps]);
  if (Result.isFailure(changes)) {
    return Result.fail(changes.failure);
  }
  return Result.succeed({
    ...plan,
    generators,
    writes: changes.success.flatMap(({ writes }) => writes),
    removes: changes.success.flatMap(({ removes }) => removes),
    lines: changes.success.flatMap(({ lines }) => lines),
  });
}

/** Writes what `plan` holds, then runs its generators, stopping at the first that fails. Gives the
 *  version opened. */
export function applyOpening(plan: OpeningPlan): Result.Result<string, string> {
  const { root, version, env } = plan;
  for (const { file, text } of plan.writes) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  for (const file of plan.removes) {
    rmSync(path.join(root, file));
  }
  const written = readVersion(root);
  if (Result.isFailure(written) || written.success !== version) {
    return Result.fail(`package.json does not name ${version} once written`);
  }
  for (const { command, args } of plan.generators) {
    const options = env === undefined ? { cwd: root } : { cwd: root, env };
    const { code, stdout, stderr } = run(command, args, options);
    if (code !== 0) {
      const name = [command, ...args].join(" ");
      return Result.fail(`${name} failed:\n${`${stdout}${stderr}`.trim()}`);
    }
  }
  return Result.succeed(version);
}

/** The plan of `request` on the repository as it is: its lock, its tags and its opened version. */
function planOnRepository(request: OpeningRequest): Result.Result<OpeningPlan, string> {
  const { root, env } = request;
  const lock = readLock(textOf(root, "history.lock.json") ?? "");
  if (Result.isFailure(lock)) {
    return Result.fail(`history.lock.json: ${lock.failure}`);
  }
  const state = Result.all({ tags: releasedTags(root, env), current: readVersion(root) });
  if (Result.isFailure(state)) {
    return Result.fail(state.failure);
  }
  return planOpening({ ...request, ...state.success, lock: lock.success });
}

/** `pnpm release:open`: plans and applies the opening, says what it did, and gives the exit code. */
export function openVersion(request: OpeningRequest, output: Output): number {
  const planned = planOnRepository(request);
  if (Result.isFailure(planned)) {
    output.err(`✗ ${planned.failure}`);
    return 1;
  }
  const plan = planned.success;
  const applied = applyOpening(plan);
  for (const line of plan.lines) {
    output.out(line);
  }
  if (Result.isFailure(applied)) {
    output.err(`✗ ${applied.failure}`);
    return 1;
  }
  if (plan.writes.length > 0) {
    output.out("  nothing committed: commit the opening in a pull request");
  }
  return 0;
}
