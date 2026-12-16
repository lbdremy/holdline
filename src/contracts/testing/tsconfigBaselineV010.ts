// The writer of a 0.1.0 `tsconfig-baseline`, byte for byte as holdline 0.2.0 wrote it: every
// configuration in one file. No command writes one any more; the tests write the legacy files, and
// the single tsconfig.json ones, that the commands still read. It states the released shape itself,
// which only the contracts may import from its frozen module.
import { stampUrl } from "../stamp.js";

/** A 0.1.0 baseline's body: the configurations listed, and their entries. */
interface Body {
  readonly configs: readonly string[];
  readonly entries: readonly {
    readonly config: string;
    readonly option: string;
    readonly reason: string;
  }[];
}

/** The `$comment` holdline 0.2.0 wrote second in the file. */
const COMMENT =
  "Written by holdline: the compiler options this repository keeps looser than the strictest, each with its reason. Turn an option on and run `holdline tsconfig prune` to remove its entry; only the maintainer adds one, by hand, with its reason.";

/** The text of a 0.1.0 baseline holding `value`: `$schema`, `$comment`, then the body, its keys in
 *  the released order. */
export function writeTsconfigBaselineV010({ configs, entries }: Body): string {
  const document = {
    $schema: stampUrl("tsconfig-baseline", "0.1.0"),
    $comment: COMMENT,
    configs,
    entries: entries.map(({ config, option, reason }) => ({ config, option, reason })),
  };
  return `${JSON.stringify(document, null, 2)}\n`;
}
