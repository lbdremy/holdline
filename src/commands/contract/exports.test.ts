import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import * as conformanceEntry from "./conformance/index.js";
import * as entry from "./index.js";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

const INDEX = "./index.ts";
const CONFORMANCE = "./conformance/index.ts";

/** The library's own names, unchanged. */
const libraryValues = [
  "DocumentOutput",
  "OPTION_HELP",
  "Written",
  "argShapes",
  "catalogue",
  "commandContract",
  "defineCommand",
  "defineGroup",
  "defineProgram",
  "document",
  "encodedText",
  "flagShapes",
  "fullName",
  "kebabCase",
  "messages",
  "reject",
  "strip",
  "usageSpec",
  "written",
];
const libraryTypes = [
  "ArgShape",
  "Binding",
  "Catalogue",
  "Command",
  "CommandContract",
  "CommandDef",
  "Document",
  "ErrorContract",
  "ExitCode",
  "FlagShape",
  "Group",
  "Grouping",
  "JsonSchema",
  "RefusalSource",
  "StdinContract",
  "Inputs",
  "Io",
  "Parsed",
  "Program",
  "ProgramExits",
  "Runner",
  "Source",
  "Tagged",
  "Terminal",
  "Undeclared",
];

/** The names the port's gains add. */
const gainValues = [
  "AliasAnnotationId",
  "CompleterAnnotationId",
  "OptionalValueAnnotationId",
  "PreflightRefused",
  "Refused",
  "isEnvFree",
  "stdinFlagHelp",
];
/** The refusal annotations and the refusal path notation, from the library's refusal walk. */
const refusalValues = ["refusalLabel", "refusalMessage", "refusalOverride", "refusalPath"];

const gainTypes = [
  "Completer",
  "ErrorText",
  "GuardedCall",
  "GuardRefusal",
  "PreflightCall",
  "ProgramUsage",
  "RunContext",
  "StdinDocument",
];

const withoutComments = (source: string): string =>
  source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/** The names an entry re-exports; throws on a statement that is not a re-export. */
function reExported(source: string): string[] {
  const statements = withoutComments(source)
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s !== "");
  const names: string[] = [];
  for (const statement of statements) {
    const match = /^export (?:type )?\{([^}]*)\} from "[^"]+"$/.exec(statement);
    if (match === null) {
      throw new Error(`not a re-export: ${statement}`);
    }
    for (const name of (match[1] ?? "").split(",")) {
      if (name.trim() !== "") names.push(name.trim());
    }
  }
  return names;
}

describe("the root entry", () => {
  test("exposes exactly the library's values, the gains' and the refusal annotations' at run time", () => {
    expect(Object.keys(entry).toSorted()).toStrictEqual(
      [...libraryValues, ...gainValues, ...refusalValues].toSorted(),
    );
  });

  test("only re-exports, and the names it re-exports are the library's, the gains' and the refusal annotations'", () => {
    expect(reExported(read(INDEX)).toSorted()).toStrictEqual(
      [...libraryValues, ...gainValues, ...refusalValues, ...libraryTypes, ...gainTypes].toSorted(),
    );
  });
});

describe("the conformance entry", () => {
  test("exposes exactly conformance at run time", () => {
    expect(Object.keys(conformanceEntry)).toStrictEqual(["conformance"]);
  });

  test("only re-exports ConformanceReport and conformance", () => {
    expect(reExported(read(CONFORMANCE)).toSorted()).toStrictEqual([
      "ConformanceReport",
      "conformance",
    ]);
  });
});
