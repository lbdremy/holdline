// holdline's version: the `version` of its package.json, read beside the code. The path is
// resolved from this module's own URL, three folders up, so it is the same from src/adapters/system/ and
// from a built dist/adapters/system/.
import { readFileSync } from "node:fs";

const PACKAGE_JSON = new URL("../../../package.json", import.meta.url);

/** The `version` of holdline's package.json; a package.json without one is a defect. */
export function packageVersion(): string {
  const manifest: unknown = JSON.parse(readFileSync(PACKAGE_JSON, "utf8"));
  const version: unknown =
    typeof manifest === "object" && manifest !== null ? Reflect.get(manifest, "version") : null;
  if (typeof version !== "string") {
    throw new TypeError(`holdline's package.json has no version: ${PACKAGE_JSON.pathname}`);
  }
  return version;
}
