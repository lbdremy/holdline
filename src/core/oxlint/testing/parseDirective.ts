// phax's `parseDirective`, for the tests: one comment's text read through `directivesOf`, the
// directive without its file and line, or `undefined` when the comment is none.
import { directivesOf } from "../directives.logic.js";
import type { Directive } from "../directives.logic.js";

/** What one comment's text says as a directive; `undefined` when it is none. */
export function parseDirective(
  value: string,
): Pick<Directive, "word" | "kind" | "rules" | "reason"> | undefined {
  const [directive] = directivesOf("a.ts", [{ value, line: 1 }]);
  if (directive === undefined) {
    return undefined;
  }
  const { word, kind, rules, reason } = directive;
  return { word, kind, rules, reason };
}
