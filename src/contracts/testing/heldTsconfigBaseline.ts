// What the text of a tsconfig-baseline holds, for the tests that read back a written file: the
// configurations it lists and its entries, in written order. A file of tsconfig.json alone is read
// upgraded to that configuration's value, so it is turned back into the two lists.
import { holdline } from "../holdline.js";

interface Held {
  readonly configs: readonly string[];
  readonly entries: readonly {
    readonly config: string;
    readonly option: string;
    readonly reason: string;
  }[];
}

/** What `text` holds; a text that is no tsconfig-baseline fails the test. */
export function heldBy(text: string): Held {
  const read = holdline.parse["tsconfig-baseline"](text);
  if (!read.ok) {
    throw new Error(`not a tsconfig-baseline: ${read.failure.message}`);
  }
  const { value } = read;
  if ("configs" in value) {
    return value;
  }
  const { config, entries } = value;
  return {
    configs: [config],
    entries: entries.map(({ option, reason }) => ({ config, option, reason })),
  };
}
