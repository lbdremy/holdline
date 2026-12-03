// The `usage` CLI (https://usage.jdx.dev), run on a usage spec: `usage generate json -f -` reads
// the KDL on stdin and writes the spec as JSON.
import { spawnSync } from "node:child_process";

/** What the `usage` CLI answered for a spec: its JSON, or why there is none. */
export type UsageJson =
  | { readonly tag: "Json"; readonly json: string }
  | { readonly tag: "NotInstalled" }
  | { readonly tag: "Failed"; readonly status: number | null; readonly output: string };

const isNotFound = (error: Readonly<Error>): boolean =>
  ("code" in error && error.code === "ENOENT") || error.message.includes("ENOENT");

/** The `usage` CLI's JSON for the KDL usage spec `kdl`. */
export function usageJson(kdl: string): UsageJson {
  const result = spawnSync("usage", ["generate", "json", "-f", "-"], {
    encoding: "utf8",
    input: kdl,
  });
  if (result.error !== undefined) {
    return isNotFound(result.error)
      ? { tag: "NotInstalled" }
      : { tag: "Failed", status: null, output: result.error.message };
  }
  if (result.status !== 0) {
    const output = [result.stdout, result.stderr].filter((text) => text !== "").join("\n");
    return { tag: "Failed", status: result.status, output };
  }
  return { tag: "Json", json: result.stdout };
}
