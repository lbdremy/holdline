// `pnpm gen:type-escapes-docs`: writes the rule pages into docs/type-escapes/. It takes no argument
// and reads no environment.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { freshRulePages } from "./rulePages.js";
import { ROOT } from "./samples.js";

for (const page of freshRulePages()) {
  const file = path.join(ROOT, page.file);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, page.text);
}
