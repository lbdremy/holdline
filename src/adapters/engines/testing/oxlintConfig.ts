// An Oxlint configuration's text, read with comments and trailing commas: where it stands with the
// type-escapes plugin, and the edit that turns the plugin on, which only inserts text. The wiring
// has three parts: the plugin loaded, its four rules as errors, and the override that turns them
// off on the plugin's own samples. Under testing/, as only `pnpm wire:type-escapes`, repository
// tooling, calls it: holdline's build does not ship it.
import { Result, Schema } from "effect";
import {
  appended,
  eolOf,
  indentUnit,
  lineIndent,
  memberIndent,
  objectTreeOf,
  readJsonc,
  withoutBom,
} from "../jsoncText.js";
import type { Tree } from "../jsoncText.js";

/** The plugin's source, which the wiring loads, and the package export, which also counts. */
const SOURCE = "./src/cli/typeEscapes.composition.ts";
const SPECIFIERS: ReadonlySet<unknown> = new Set([SOURCE, "@lbdremy/holdline/oxlint-plugin"]);

const PREFIX = "type-escapes/";
const RULES = [
  "no-type-predicate",
  "no-assertion-function",
  "no-ambient-value",
  "no-definite-assignment",
].map((rule) => `${PREFIX}${rule}`);

/** The samples, which hold each rule's failing forms on purpose. */
const SAMPLES = "src/cli/testing/typeEscapes/samples/**";
const SAMPLES_COMMENT =
  "// The samples show each rule's failing forms on purpose; their own tests hold them.";

/** Where a configuration stands with the type-escapes wiring. */
export type Wiring =
  | { readonly kind: "unwired" }
  | { readonly kind: "wired" }
  | {
      readonly kind: "partial";
      readonly present: readonly string[];
      readonly missing: readonly string[];
    }
  | { readonly kind: "unreadable"; readonly message: string };

const Rules = Schema.Record(Schema.String, Schema.Unknown);
const Override = Schema.Struct({
  files: Schema.optionalKey(Schema.Unknown),
  excludeFiles: Schema.optionalKey(Schema.Unknown),
  rules: Schema.optionalKey(Rules),
});

/** What the wiring reads of a configuration, one member at a time so that each is named. */
const decodeJsPlugins = Schema.decodeUnknownResult(
  Schema.Struct({ jsPlugins: Schema.optionalKey(Schema.Array(Schema.Unknown)) }),
);
const decodeRules = Schema.decodeUnknownResult(Schema.Struct({ rules: Schema.optionalKey(Rules) }));
const decodeOverrides = Schema.decodeUnknownResult(
  Schema.Struct({ overrides: Schema.optionalKey(Schema.Array(Override)) }),
);

/** The members the wiring reads, absent ones empty. */
interface Config {
  readonly jsPlugins: readonly unknown[];
  readonly rules: Readonly<Record<string, unknown>>;
  readonly overrides: readonly (typeof Override.Type)[];
}

type Decoded =
  | { readonly ok: true; readonly config: Config }
  | { readonly ok: false; readonly message: string };

const refused = (message: string): Decoded => ({ ok: false, message });

function configOf(text: string): Decoded {
  const parsed = readJsonc(text);
  if (!parsed.ok) {
    return refused(parsed.message);
  }
  if (!parsed.isObject) {
    return refused("its root is not an object");
  }
  const plugins = decodeJsPlugins(parsed.value);
  if (Result.isFailure(plugins)) {
    return refused("its jsPlugins is not an array");
  }
  const rules = decodeRules(parsed.value);
  if (Result.isFailure(rules)) {
    return refused("its rules is not an object");
  }
  const overrides = decodeOverrides(parsed.value);
  if (Result.isFailure(overrides)) {
    return refused("its overrides is not an array of objects whose rules is an object");
  }
  return {
    ok: true,
    config: {
      jsPlugins: plugins.success.jsPlugins ?? [],
      rules: rules.success.rules ?? {},
      overrides: overrides.success.overrides ?? [],
    },
  };
}

const named = (rules: Readonly<Record<string, unknown>>): readonly string[] =>
  Object.keys(rules).filter((rule) => rule.startsWith(PREFIX));

/** Whether an override is the wiring's: on the samples exactly, its four rules off. */
const isSamplesOverride = ({ files, excludeFiles, rules = {} }: typeof Override.Type): boolean =>
  excludeFiles === undefined &&
  JSON.stringify(files) === JSON.stringify([SAMPLES]) &&
  RULES.every((rule) => rules[rule] === "off");

/** Where the configuration of `text` stands: `wired` when it holds the three parts, `unwired` when
 *  it holds none of them and names no type-escapes rule, `partial` otherwise. */
export function wiringOf(text: string): Wiring {
  const decoded = configOf(text);
  if (!decoded.ok) {
    return { kind: "unreadable", message: decoded.message };
  }
  const { jsPlugins, rules, overrides } = decoded.config;
  const specifier = jsPlugins.find((plugin) => SPECIFIERS.has(plugin));
  const samples = overrides.find((override) => isSamplesOverride(override));
  const others = overrides.filter((override) => override !== samples);
  const present = [
    ...(specifier === undefined ? [] : [`jsPlugins loads ${JSON.stringify(specifier)}`]),
    ...named(rules).map((rule) => `rules sets "${rule}" to ${JSON.stringify(rules[rule])}`),
    ...(samples === undefined ? [] : [`the override turning the four rules off on ${SAMPLES}`]),
  ];
  const strays = others.flatMap((override) => {
    const names = named(override.rules ?? {});
    return names.length === 0
      ? []
      : [`an override on ${JSON.stringify(override.files)} naming ${names.join(", ")}`];
  });
  const missing = [
    ...(specifier === undefined ? [`jsPlugins loading "${SOURCE}"`] : []),
    ...RULES.filter((rule) => rules[rule] !== "error").map(
      (rule) => `rules setting "${rule}" to "error"`,
    ),
    ...(samples === undefined ? [`the override turning the four rules off on ${SAMPLES}`] : []),
  ];
  if (missing.length === 0 && strays.length === 0) {
    return { kind: "wired" };
  }
  return present.length === 0 && strays.length === 0
    ? { kind: "unwired" }
    : { kind: "partial", present: [...present, ...strays], missing };
}

/** A configuration's tree, and the layout its new members take. */
interface Shape {
  readonly text: string;
  readonly root: Tree;
  readonly eol: string;
  readonly unit: string;
}

/** The root's member named `key`, its key and value as children. */
const memberOf = (root: Tree, key: string): Tree | undefined =>
  root.children?.find(({ children }) => children?.[0]?.value === key);

/** Appends `members`, each a list of lines, to the root or to the value of its member `property`.
 *  `after` names the root's member the new ones follow, when it is not the last. */
function append(
  { text, root, eol }: Shape,
  members: readonly (readonly string[])[],
  { property, after }: { readonly property?: Tree | undefined; readonly after?: string } = {},
): string {
  const previous = after === undefined ? undefined : memberOf(root, after);
  const upTo =
    previous === undefined
      ? root
      : { ...root, children: root.children?.slice(0, root.children.indexOf(previous) + 1) ?? [] };
  const container = property?.children?.[1] ?? upTo;
  const closeIndent = lineIndent(text, property?.offset ?? root.offset);
  const indent = memberIndent(text, container, closeIndent);
  const written = members.map((lines) => lines.join(`${eol}${indent}`));
  return appended(text, container, { members: written, indent, closeIndent, eol });
}

/** The lines of `open`, `members` one level in with a comma between them, and `close`. */
const nested = (
  unit: string,
  [open, close]: readonly [string, string],
  members: readonly (readonly string[])[],
): readonly string[] => [
  open,
  ...members.flatMap((lines, at) =>
    lines.map((line, row) => {
      const comma = row === lines.length - 1 && at < members.length - 1 ? "," : "";
      return `${unit}${line}${comma}`;
    }),
  ),
  close,
];

const ruleLines = (value: string): readonly (readonly string[])[] =>
  RULES.map((rule) => [`"${rule}": "${value}"`]);

/** The plugin's source in `jsPlugins`: the member created after `plugins`, or the source appended
 *  to it, on its line when the array is written on one. */
function loadPlugin(shape: Shape): string {
  const { text, root } = shape;
  const source = JSON.stringify(SOURCE);
  const property = memberOf(root, "jsPlugins");
  const array = property?.children?.[1];
  if (array === undefined) {
    return append(shape, [[`"jsPlugins": [${source}]`]], { after: "plugins" });
  }
  if (text.slice(array.offset, array.offset + array.length).includes("\n")) {
    return append(shape, [[source]], { property });
  }
  const last = array.children?.at(-1);
  const offset = last === undefined ? array.offset + 1 : last.offset + last.length;
  const inserted = last === undefined ? source : `, ${source}`;
  return `${text.slice(0, offset)}${inserted}${text.slice(offset)}`;
}

/** The four rules as errors, at the end of `rules`. */
function turnOnRules(shape: Shape): string {
  const property = memberOf(shape.root, "rules");
  return property === undefined
    ? append(shape, [nested(shape.unit, ['"rules": {', "}"], ruleLines("error"))])
    : append(shape, ruleLines("error"), { property });
}

/** The samples' override, last of `overrides`. */
function overrideSamples(shape: Shape): string {
  const { unit } = shape;
  const element = [
    SAMPLES_COMMENT,
    ...nested(
      unit,
      ["{", "}"],
      [
        [`"files": [${JSON.stringify(SAMPLES)}]`],
        nested(unit, ['"rules": {', "}"], ruleLines("off")),
      ],
    ),
  ];
  const property = memberOf(shape.root, "overrides");
  return property === undefined
    ? append(shape, [nested(unit, ['"overrides": [', "]"], [element])])
    : append(shape, [element], { property });
}

/** `text` read into its tree and layout, or `undefined` when its root is not an object. */
function shapeOf(text: string): Shape | undefined {
  const root = objectTreeOf(text);
  if (root === undefined) {
    return undefined;
  }
  const rootClose = lineIndent(text, root.offset);
  const unit = indentUnit(rootClose, memberIndent(text, root, rootClose));
  return { text, root, eol: eolOf(text), unit };
}

/** An unwired configuration's `text` with the plugin loaded, its four rules as errors and the
 *  samples' override. Only text is inserted: every comment, the indentation, the line ending, a
 *  trailing comma and a byte-order mark stay. Any other text is returned as it is. */
export function wire(text: string): string {
  if (wiringOf(text).kind !== "unwired") {
    return text;
  }
  const body = withoutBom(text);
  let wired = body;
  for (const step of [loadPlugin, turnOnRules, overrideSamples]) {
    const shape = shapeOf(wired);
    wired = shape === undefined ? wired : step(shape);
  }
  return `${text.slice(0, text.length - body.length)}${wired}`;
}
