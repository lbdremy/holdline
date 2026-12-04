// `holdline --usage`: the usage spec the command library renders from the program's definitions,
// in KDL, or as JSON through the `usage` CLI. The entry answers it when the call is the usage flag
// alone, with or without its format; the runner answers, or refuses, any other call. The `usage`
// CLI, stdout and stderr are what the composition (main.ts) gives it.

const USAGE_FLAG = "--usage";
const FORMAT_OPTION = "--usage-format";

/** The formats `--usage` answers in. */
const FORMATS = ["kdl", "json"] as const;

type UsageFormat = (typeof FORMATS)[number];

/** `word` as a format, when it names one. */
const formatNamed = (word: string | undefined): UsageFormat | undefined =>
  FORMATS.find((format) => format === word);

/** The format the words beside the usage flag ask for: none (`kdl`), `--usage-format <format>` or
 *  `--usage-format=<format>`; `undefined` for any other words. */
function formatAsked(words: readonly string[]): UsageFormat | undefined {
  const [option, value, ...more] = words;
  if (option === undefined) {
    return "kdl";
  }
  if (more.length > 0) {
    return undefined;
  }
  if (value === undefined) {
    return option.startsWith(`${FORMAT_OPTION}=`)
      ? formatNamed(option.slice(FORMAT_OPTION.length + 1))
      : undefined;
  }
  return option === FORMAT_OPTION ? formatNamed(value) : undefined;
}

/**
 * The format a call asks the usage spec in, when the call is `--usage` alone, or `--usage` and
 * `--usage-format <kdl|json>` (spaced or attached with `=`) in either order. `undefined` for any
 * other call: an extra word, a repeated flag, a format missing or not one of the two.
 */
export function usageAsked(args: readonly string[]): UsageFormat | undefined {
  const beside = args.filter((word) => word !== USAGE_FLAG);
  const onceAtAnEnd =
    args.length - beside.length === 1 && (args[0] === USAGE_FLAG || args.at(-1) === USAGE_FLAG);
  return onceAtAnEnd ? formatAsked(beside) : undefined;
}

const NOT_INSTALLED =
  "Error: The `usage` CLI is required for --usage-format json but was not found on PATH.\n" +
  "Install it with: brew install usage\n" +
  "See https://usage.jdx.dev/cli/ for other install options.\n" +
  "Tip: Run `holdline --usage` (without --usage-format) for the KDL format, which has no external dependency.\n";

/** What the `usage` CLI answered for a spec: its JSON, or why there is none. */
type UsageJson =
  | { readonly tag: "Json"; readonly json: string }
  | { readonly tag: "NotInstalled" }
  | { readonly tag: "Failed"; readonly status: number | null; readonly output: string };

/** What `--usage` writes with and reads the `usage` CLI through. */
export interface UsageIo {
  readonly writeStdout: (text: string) => Promise<void>;
  readonly writeStderr: (text: string) => Promise<void>;
  readonly usageJson: (kdl: string) => UsageJson;
}

/** Answers `--usage` with the KDL usage spec `spec` in `format`, and the code the call exits with,
 *  once the answer is handed off. */
export async function answerUsage(
  spec: string,
  format: UsageFormat,
  { writeStdout, writeStderr, usageJson }: UsageIo,
): Promise<number> {
  if (format === "kdl") {
    await writeStdout(spec);
    return 0;
  }
  const answered = usageJson(spec);
  if (answered.tag === "NotInstalled") {
    await writeStderr(NOT_INSTALLED);
    return 1;
  }
  if (answered.tag === "Failed") {
    await writeStderr(
      `Error: usage generate json failed (exit ${String(answered.status)}):\n${answered.output}\n`,
    );
    return 1;
  }
  await writeStdout(answered.json);
  return 0;
}
