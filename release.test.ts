import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

// The release's wiring, as the maintainer committed it (spec npm-release, §5.14-§5.22): the workflows
// are read as text, in the order of their steps, and the preflight is run on a folder made for each
// case.

const root = new URL("./", import.meta.url);
const read = (file: string): string => readFileSync(new URL(file, root), "utf8");
const PREFLIGHT = new URL("scripts/release/preflight.sh", root).pathname;

/** Where each of `names` first appears in `text`, in the order given; -1 for a name it lacks. */
const positions = (text: string, names: readonly string[]): readonly number[] =>
  names.map((name) => text.indexOf(name));

/** Whether `numbers` go up, each above the one before it. */
const ascending = (numbers: readonly number[]): boolean =>
  numbers.slice(1).every((n, i) => (numbers[i] ?? Number.POSITIVE_INFINITY) < n);

/** Every `uses:` of a workflow, the action and the ref it is pinned to. */
const actions = (workflow: string): readonly string[] =>
  [...workflow.matchAll(/^\s*-?\s*uses: (?<action>\S+)/gmu)].map(
    ({ groups }) => groups?.["action"] ?? "",
  );

describe(".github/workflows/release.yml", () => {
  const release = read(".github/workflows/release.yml");

  test("runs on a pushed tag v*, and on nothing else", () => {
    expect(release).toMatch(/^on:\n {2}push:\n {4}tags:\n {6}- "v\*"\n\n/mu);
    expect(release).not.toContain("pull_request");
    expect(release).not.toContain("workflow_dispatch");
  });

  test("publishes through the trusted publisher, with provenance, and no npm token", () => {
    expect(release).toContain("id-token: write");
    expect(release).toMatch(/run: npm publish .* --provenance\n/u);
    expect(release).not.toMatch(/NPM_TOKEN|NODE_AUTH_TOKEN|npm_token/iu);
  });

  test("pins every action to a commit", () => {
    expect(actions(release).length).toBeGreaterThan(0);
    for (const action of actions(release)) {
      expect(action).toMatch(/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/u);
    }
  });

  test("publishes only after every check, and deploys and releases only after the publish", () => {
    const order = positions(release, [
      "name: Preflight",
      "run: pnpm check:full",
      "run: pnpm audit:security",
      "run: pnpm site:build",
      "run: pnpm build",
      "run: bash scripts/package/verify.sh",
      "name: Publish",
      "name: Deploy the docs site",
      "name: GitHub Release",
    ]);
    expect(order).not.toContain(-1);
    expect(ascending(order)).toBe(true);
  });
});

describe(".github/workflows/docs-deploy.yml", () => {
  const deploy = read(".github/workflows/docs-deploy.yml");

  test("runs only by hand, for a tag", () => {
    expect(deploy).toMatch(/^on:\n {2}workflow_dispatch:\n {4}inputs:\n {6}tag:\n/mu);
    expect(deploy).not.toMatch(/^ {2}(?:push|pull_request|schedule):/mu);
    expect(deploy).toMatch(/ref: refs\/tags\/\$\{\{ inputs\.tag \}\}\n/u);
  });

  test("builds the site and deploys it, and publishes nothing", () => {
    const order = positions(deploy, [
      "run: pnpm site:build",
      "deploy --config site/wrangler.jsonc",
    ]);
    expect(order).not.toContain(-1);
    expect(ascending(order)).toBe(true);
    expect(deploy).not.toContain("npm publish");
    expect(deploy).not.toContain("id-token");
  });

  test("pins every action to a commit", () => {
    for (const action of actions(deploy)) {
      expect(action).toMatch(/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/u);
    }
  });
});

describe("scripts/release/preflight.sh", () => {
  let dir = "";

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "holdline-preflight-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  /** A repository at `version` whose written formats are stamped as `stamps` says, with notes or not. */
  function repository(
    version: string,
    stamps: Readonly<Record<string, string>>,
    notes = true,
  ): void {
    writeFileSync(path.join(dir, "package.json"), JSON.stringify({ version }));
    mkdirSync(path.join(dir, "json"));
    for (const [format, stamp] of Object.entries(stamps)) {
      const $id = `https://unpkg.com/@lbdremy/holdline@${stamp}/json/${format}.schema.json`;
      writeFileSync(path.join(dir, `json/${format}.schema.json`), JSON.stringify({ $id }));
    }
    writeFileSync(
      path.join(dir, "json/oxlint-report.schema.json"),
      JSON.stringify({ $schema: "http://json-schema.org/draft-07/schema#" }),
    );
    if (notes) {
      mkdirSync(path.join(dir, "docs/releases"), { recursive: true });
      writeFileSync(path.join(dir, `docs/releases/${version}.md`), "# notes\n");
    }
  }

  const preflight = (tag: string): { readonly code: number | null; readonly stderr: string } => {
    const ran = spawnSync("bash", [PREFLIGHT, tag], { cwd: dir, encoding: "utf8" });
    return { code: ran.status, stderr: ran.stderr };
  };

  test("passes a tag that names the manifest's version, every stamp at or below it", () => {
    repository("0.1.0", { "oxlint-baseline": "0.1.0", "check-answer": "0.0.9" });
    expect(preflight("v0.1.0").code).toBe(0);
  });

  test("stops a tag that disagrees with the manifest, naming both versions", () => {
    repository("0.1.0", { "oxlint-baseline": "0.1.0" });
    const ran = preflight("v0.1.1");
    expect(ran.code).not.toBe(0);
    expect(ran.stderr).toContain("v0.1.1");
    expect(ran.stderr).toContain("0.1.0");
  });

  test("stops a release with a format stamped above it, naming the format and its stamp", () => {
    repository("0.1.0", { "oxlint-baseline": "0.1.0", "check-answer": "0.2.0" });
    const ran = preflight("v0.1.0");
    expect(ran.code).not.toBe(0);
    expect(ran.stderr).toContain("check-answer 0.2.0");
  });

  test("stops a release without its upgrade notes", () => {
    repository("0.1.0", { "oxlint-baseline": "0.1.0" }, false);
    const ran = preflight("v0.1.0");
    expect(ran.code).not.toBe(0);
    expect(ran.stderr).toContain("docs/releases/0.1.0.md");
  });

  test("stops a tag that is not v<X.Y.Z>", () => {
    repository("0.1.0", { "oxlint-baseline": "0.1.0" });
    expect(preflight("0.1.0").code).not.toBe(0);
    expect(preflight("v0.1").code).not.toBe(0);
  });
});
