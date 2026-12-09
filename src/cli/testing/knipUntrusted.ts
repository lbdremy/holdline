// The reports no Knip command may trust, as the process tests give them: each stdin that holds no
// report of holdline's reporter, alone or after a readable report, and each second `--report` file
// that cannot be read or trusted. Every case is refused with 2, writing nothing, its message naming
// the reporter's invocation and none of the readable report's findings.
import { reportText } from "./knipReports.js";
import { diagnostic, reportOf as oxlintReportOf } from "./oxlintReports.js";

/** The invocation of holdline's reporter every refusal of a report names. */
export const REPORTER = "knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter";

/** One call a command must refuse: what it adds to the command, its stdin, whether stdin is a
 *  terminal, the files it writes first, and the start of the refusal's message. */
interface Untrusted {
  readonly label: string;
  readonly args: readonly string[];
  readonly input: string;
  readonly terminal: boolean;
  readonly files: Readonly<Record<string, string>>;
  readonly says: string;
}

/** What Knip's own JSON reporter prints: an `issues` list, and no hint. */
const KNIP_JSON = JSON.stringify({
  issues: [{ file: "src/b.ts", exports: [{ name: "unusedB", line: 2, col: 14, pos: 37 }] }],
});

/** What stdin can hold that is no report of holdline's reporter. */
const STDIN = [
  { held: "nothing", input: "", terminal: false, says: "stdin is empty" },
  { held: "{oops", input: "{oops", terminal: false, says: "stdin is not JSON" },
  {
    held: "an Oxlint report",
    input: oxlintReportOf(1, [diagnostic("src/b.ts", "eslint(no-unused-vars)", "error")]),
    terminal: false,
    says: "stdin is JSON but not a Knip report",
  },
  {
    held: "Knip's JSON reporter",
    input: KNIP_JSON,
    terminal: false,
    says: "stdin holds Knip's JSON reporter",
  },
  { held: "a terminal", input: "", terminal: true, says: "stdin is a terminal" },
];

/** Every call a command must refuse, `readable` naming a file that holds a report it reads. */
export function untrusted(readable: string): readonly Untrusted[] {
  const after = ["--report", readable, "--report"];
  const second = (file: string, text: string | null, says: string): Untrusted => ({
    label: `a second --report, ${says}`,
    args: [...after, file],
    input: "",
    terminal: false,
    files: text === null ? {} : { [file]: text },
    says: `${file} ${says}`,
  });
  return [
    ...STDIN.flatMap(({ held, input, terminal, says }) => [
      {
        label: `stdin holding ${held}, with no --report`,
        args: [],
        input,
        terminal,
        files: {},
        says,
      },
      {
        label: `stdin holding ${held}, after --report ${readable}`,
        args: [...after, "-"],
        input,
        terminal,
        files: {},
        says,
      },
    ]),
    second("missing.json", null, "does not exist"),
    second("broken.json", "{oops", "is not JSON"),
    second(
      "unloaded.json",
      reportText([], { configLoadErrors: true }),
      "is the report of a Knip run that could not load a configuration file",
    ),
  ];
}
