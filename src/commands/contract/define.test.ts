import { Effect } from "effect";
import * as Schema from "effect/Schema";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  defineCommand,
  defineGroup,
  defineProgram,
  fullName,
  reject,
  strip,
  type Command,
} from "./index.js";

const Flags = Schema.Struct({ to: Schema.String });

// A command as the library holds one: its run, which a definition never calls, answers nothing.
const command: Command = {
  name: "rename",
  summary: "Rename",
  input: {},
  exits: {},
  run: () => {
    throw new Error("never run by a definition");
  },
  render: () => "",
};

describe("definitions are the values they are given", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test("defineCommand answers its argument", () => {
    expect(defineCommand(command)).toBe(command);
  });

  test("defineProgram answers its argument", () => {
    const p = {
      name: "tool",
      version: "1.0.0",
      exits: { refused: 64, defect: 99 },
      commands: [],
    };
    expect(defineProgram(p)).toBe(p);
  });

  test("reject and strip pair the contract with its policy", () => {
    const rejected = reject(Flags);
    expect(rejected).toStrictEqual({ contract: Flags, undeclared: "reject" });
    expect(rejected.contract).toBe(Flags);
    const stripped = strip(Flags);
    expect(stripped).toStrictEqual({ contract: Flags, undeclared: "strip" });
    expect(stripped.contract).toBe(Flags);
  });

  test("records no output and no timer, and throws nothing", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {
      /* empty */
    });
    const error = vi.spyOn(console, "error").mockImplementation(() => {
      /* empty */
    });
    const write = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    expect(() => {
      defineCommand(command);
      defineProgram({
        name: "tool",
        version: "1.0.0",
        exits: { refused: 64, defect: 99 },
        commands: [],
      });
      reject(Flags);
      strip(Flags);
    }).not.toThrow();
    expect(vi.getTimerCount()).toBe(0);
    expect(log).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });
});

describe("the gains' declarations", () => {
  const leaf = defineCommand({
    name: "leaf",
    summary: "A leaf",
    input: {},
    exits: {},
    run: () => Effect.void,
  });
  const top = defineCommand({
    name: "top",
    summary: "A top command",
    input: {},
    exits: {},
    run: () => Effect.void,
  });

  test("a nested group's commands carry their chain of groups, outermost last", () => {
    const program = defineProgram({
      name: "tool",
      version: "1.0.0",
      exits: { refused: 64, defect: 70 },
      commands: [
        top,
        defineGroup({
          name: "outer",
          summary: "Outer",
          commands: [top, defineGroup({ name: "inner", summary: "Inner", commands: [leaf] })],
        }),
      ],
    });
    expect(program.commands.map(fullName)).toStrictEqual([
      ["top"],
      ["outer", "top"],
      ["outer", "inner", "leaf"],
    ]);
    expect(program.commands[2]?.group).toStrictEqual({
      name: "inner",
      summary: "Inner",
      parent: { name: "outer", summary: "Outer" },
    });
    expect(program.commands[0]?.group).toBeUndefined();
  });

  test("a stdin source keeps a text document and a required flag value only when declared", () => {
    const Doc = Schema.String;
    expect(reject(Doc, { text: true })).toStrictEqual({
      contract: Doc,
      undeclared: "reject",
      text: true,
    });
    expect(reject(Doc, { flag: "verdicts", required: true, valueRequired: true })).toStrictEqual({
      contract: Doc,
      undeclared: "reject",
      flag: "verdicts",
      required: true,
      valueRequired: true,
    });
    expect(strip(Doc, { flag: "brief" })).toStrictEqual({
      contract: Doc,
      undeclared: "strip",
      flag: "brief",
      required: false,
    });
    // A value is required of a flag only: without a flag there is none to require it of.
    expect(reject(Doc, { valueRequired: true })).toStrictEqual({
      contract: Doc,
      undeclared: "reject",
    });
  });

  test("a program keeps its usage flag and its options as given", () => {
    const options = reject(Schema.Struct({ verbose: Schema.optionalKey(Schema.Boolean) }));
    const program = defineProgram({
      name: "tool",
      version: "1.0.0",
      exits: { refused: 64, defect: 70 },
      commands: [defineGroup({ name: "g", summary: "G", commands: [leaf] })],
      usage: { flag: "usage", format: "usage-format", jsonSchema: "program" },
      options,
    });
    expect(program.usage).toStrictEqual({
      flag: "usage",
      format: "usage-format",
      jsonSchema: "program",
    });
    expect(program.options).toBe(options);
  });
});
