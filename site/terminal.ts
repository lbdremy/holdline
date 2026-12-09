// The code blocks of the docs read as a terminal: a command block (```sh) shows a `$` before each command, and an
// output block (``` with no language, which shiki reads as `txt`) marks the `✓` and `✗` that open holdline's lines,
// so the theme can colour them. Continuation lines (indented) and comments (`#`) of a command block get no prompt.
import type { transformerAddLang } from "@rspress/core/shiki-transformers";

/** A shiki transformer, as Rspress takes them in `markdown.shiki.transformers`. */
type Transformer = ReturnType<typeof transformerAddLang>;

/** The marks that open a line of holdline's output, and the class each takes. */
const MARKS: Readonly<Record<string, string>> = { "✓": "hl-ok", "✗": "hl-fail" };

/** Whether a line of a command block starts a command: not blank, not indented, not a comment. */
const startsCommand = (text: string): boolean =>
  text.trim() !== "" && !/^\s/u.test(text) && !text.startsWith("#");

export const terminal: Transformer = {
  name: "holdline:terminal",
  pre(node) {
    const { lang } = this.options;
    if (lang === "sh") {
      this.addClassToHast(node, "hl-shell");
    } else if (lang === "txt") {
      this.addClassToHast(node, "hl-output");
    }
  },
  line(node, line) {
    if (this.options.lang !== "sh") {
      return;
    }
    const text = (this.tokens[line - 1] ?? []).map(({ content }) => content).join("");
    if (startsCommand(text)) {
      this.addClassToHast(node, "hl-prompt");
    }
  },
  span(node, _line, col) {
    if (this.options.lang !== "txt" || col !== 0) {
      return;
    }
    const [first] = node.children;
    if (first?.type !== "text") {
      return;
    }
    const mark = Object.keys(MARKS).find((candidate) => first.value.startsWith(candidate));
    const className = mark === undefined ? undefined : MARKS[mark];
    if (mark === undefined || className === undefined) {
      return;
    }
    node.children = [
      {
        type: "element",
        tagName: "span",
        properties: { className: [className] },
        children: [{ type: "text", value: mark }],
      },
      { type: "text", value: first.value.slice(mark.length) },
      ...node.children.slice(1),
    ];
  },
};
