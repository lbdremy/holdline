// The package export `@lbdremy/holdline/oxlint-plugin`: the Oxlint JS plugin `type-escapes`, which
// Oxlint loads by its name or its path in `jsPlugins` and reads through its default export. Its four
// rules report the type escapes no Oxlint rule sees: a written type predicate, an assertion
// function, an ambient value and a definite-assignment `!`. What Oxlint hands it, the context and
// each node, is decoded from `unknown`, never trusted; a node that does not hold what a rule reads
// is skipped. The module imports nothing at run time, so Node loads it from source (type stripping)
// as from the build, and uses only erasable syntax.

/** A rule's visitor: one function per node type, each given the node as Oxlint hands it. */
type Visitor = Readonly<Record<string, (node: unknown) => void>>;

/** An Oxlint rule: its metadata (no options) and the visitor it builds for one file. */
interface Rule {
  readonly meta: {
    readonly type: "problem";
    readonly docs: { readonly description: string };
    readonly schema: readonly [];
  };
  readonly create: (context: unknown) => Visitor;
}

/** The ending every message shares. */
const ACCEPTED = "an accepted one is an oxlint-baseline.json entry, not a directive.";

/** The function nodes whose return type a predicate can be written on, with a body. */
const FUNCTIONS: ReadonlySet<string> = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
]);

/** `value[key]` when `value` is an object, `undefined` otherwise. */
function field(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }
  const read: unknown = Reflect.get(value, key);
  return read;
}

/** The node's `type`, or `undefined` when it has none. */
function nodeType(node: unknown): string | undefined {
  const type = field(node, "type");
  return typeof type === "string" ? type : undefined;
}

/** Whether `node[key]` is exactly `true`. */
const flag = (node: unknown, key: string): boolean => field(node, key) === true;

/** The node's own source text, or its type when the context gives none. */
function sourceText(context: unknown, node: unknown): string {
  const sourceCode = field(context, "sourceCode");
  const getText = field(sourceCode, "getText");
  if (typeof getText === "function") {
    const text: unknown = Reflect.apply(getText, sourceCode, [node]);
    if (typeof text === "string") {
      return text;
    }
  }
  return nodeType(node) ?? "this";
}

/** Reports `node` with the message `explain` writes from its source text. */
function report(context: unknown, node: unknown, explain: (text: string) => string): void {
  const send = field(context, "report");
  if (typeof send === "function" && typeof node === "object" && node !== null) {
    Reflect.apply(send, context, [{ node, message: explain(sourceText(context, node)) }]);
  }
}

/** The rule's metadata: a problem, described, taking no options. */
const meta = (description: string): Rule["meta"] => ({
  type: "problem",
  docs: { description },
  schema: [],
});

/** Whether a `TSTypePredicate` is the return type of a function written with a body. */
function writtenWithBody(predicate: unknown): boolean {
  const annotation = field(predicate, "parent");
  const owner = field(annotation, "parent");
  const ownerType = nodeType(owner);
  const body = field(owner, "body");
  return (
    nodeType(annotation) === "TSTypeAnnotation" &&
    ownerType !== undefined &&
    FUNCTIONS.has(ownerType) &&
    field(owner, "returnType") === annotation &&
    typeof body === "object" &&
    body !== null
  );
}

/** A rule over the predicates written with a body whose `asserts` is `asserts`. */
const predicateRule = (
  asserts: boolean,
  description: string,
  explain: (text: string) => string,
): Rule => ({
  meta: meta(description),
  create: (context) => ({
    TSTypePredicate: (node): void => {
      if (field(node, "asserts") === asserts && writtenWithBody(node)) {
        report(context, node, explain);
      }
    },
  }),
});

const noTypePredicate = predicateRule(
  false,
  "Reports a type predicate written on a function with a body.",
  (text) =>
    `\`${text}\` is a type predicate the compiler takes on trust. Decode instead (\`const isFact = Schema.is(Fact)\`), or let the compiler infer it; ${ACCEPTED}`,
);

const noAssertionFunction = predicateRule(
  true,
  "Reports an assertion function written with a body.",
  (text) =>
    `\`${text}\` makes an assertion function the compiler takes on trust. Return the decoded value instead (\`Schema.decodeUnknownSync(Fact)(value)\`) and use it; ${ACCEPTED}`,
);

/** A declaration file's name, as TypeScript reads one: `.d.ts`, `.d.mts`, `.d.cts`, or `.d.<ext>.ts`. */
const DECLARATION_FILE = /\.d\.(?:[cm]?ts|[^./\\]+\.ts)$/u;

/** Whether the context's file is a declaration file, where every value is ambient. */
function inDeclarationFile(context: unknown): boolean {
  const filename = field(context, "filename");
  return typeof filename === "string" && DECLARATION_FILE.test(filename);
}

/** Whether a module declaration makes what it holds ambient: `declare`d, or `declare global`. */
const ambientModule = (node: unknown): boolean =>
  nodeType(node) === "TSModuleDeclaration" &&
  (flag(node, "declare") || field(node, "kind") === "global");

/** Whether `node` sits inside an ambient module declaration, at any depth. */
function inAmbientModule(node: unknown): boolean {
  let parent = field(node, "parent");
  while (typeof parent === "object" && parent !== null) {
    if (ambientModule(parent)) {
      return true;
    }
    parent = field(parent, "parent");
  }
  return false;
}

/** Whether a declaration declares an ambient value: `declare`d, in an ambient module or file. */
const ambient = (context: unknown, node: unknown): boolean =>
  flag(node, "declare") || inAmbientModule(node) || inDeclarationFile(context);

/** The declaration's name, or the declaration itself when it has none. */
function nameOf(node: unknown): unknown {
  const id = field(node, "id");
  return typeof id === "object" && id !== null ? id : node;
}

const explainAmbient = (text: string): string =>
  `\`${text}\` is an ambient value the compiler takes on trust: nothing checks it exists at run time. Import it from the module that defines it, or define it here; ${ACCEPTED}`;

const explainField = (text: string): string =>
  `\`${text}\` is a declared field the compiler takes on trust: nothing sets it. Set it in the constructor or where it is declared; ${ACCEPTED}`;

const noAmbientValue: Rule = {
  meta: meta(
    "Reports a value declared without being defined: `declare`, or in a declaration file.",
  ),
  create: (context) => {
    /** Reports the declaration at its name when it is ambient. */
    const declared = (node: unknown): void => {
      if (ambient(context, node)) {
        report(context, nameOf(node), explainAmbient);
      }
    };
    return {
      VariableDeclaration: (node): void => {
        const declarators = field(node, "declarations");
        if (ambient(context, node) && Array.isArray(declarators)) {
          for (const declarator of declarators) {
            report(context, nameOf(declarator), explainAmbient);
          }
        }
      },
      TSDeclareFunction: declared,
      ClassDeclaration: declared,
      TSEnumDeclaration: declared,
      PropertyDefinition: (node): void => {
        if (flag(node, "declare")) {
          report(context, field(node, "key"), explainField);
        }
      },
    };
  },
};

const explainDefinite = (text: string): string =>
  `\`${text}\` carries a definite-assignment ! the compiler takes on trust. Set the value where it is declared or in the constructor, or make it optional; ${ACCEPTED}`;

const noDefiniteAssignment: Rule = {
  meta: meta("Reports a variable or a class field declared with a definite-assignment `!`."),
  create: (context) => ({
    VariableDeclarator: (node): void => {
      if (flag(node, "definite")) {
        report(context, field(node, "id"), explainDefinite);
      }
    },
    PropertyDefinition: (node): void => {
      if (flag(node, "definite")) {
        report(context, field(node, "key"), explainDefinite);
      }
    },
  }),
};

/** The plugin Oxlint registers: `type-escapes`, with its four rules. */
const typeEscapes: {
  readonly meta: { readonly name: "type-escapes" };
  readonly rules: Readonly<Record<string, Rule>>;
} = {
  meta: { name: "type-escapes" },
  rules: {
    "no-type-predicate": noTypePredicate,
    "no-assertion-function": noAssertionFunction,
    "no-ambient-value": noAmbientValue,
    "no-definite-assignment": noDefiniteAssignment,
  },
};

export default typeEscapes;
