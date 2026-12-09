// One Knip report read from stdin or a file: each kind of input holdline cannot trust refused with
// its reason, naming where it came from and the reporter invocation that writes a report.
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import { readReport } from "./report.logic.js";
import type { ReportSource } from "./report.logic.js";

const REPORTER = "knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter";

const BODY = {
  reported: ["exports", "files"],
  findings: [{ file: "src/b.ts", type: "exports", name: "unusedB" }],
  hints: [],
  hintsGiven: true,
  configLoadErrors: false,
};

const REPORT = holdline.write("knip-report", BODY);

const STDIN: ReportSource = { kind: "stdin" };
const FILE: ReportSource = { kind: "file", file: "reports/knip-production.json" };

const text = (value: string): { readonly kind: "text"; readonly text: string } => ({
  kind: "text",
  text: value,
});

/** Knip's own JSON reporter's output, which holds no hint. */
const KNIP_JSON = JSON.stringify({
  issues: [{ file: "src/b.ts", exports: [{ name: "unusedB", line: 1, col: 14, pos: 13 }] }],
});

const NEWER = JSON.stringify({
  $schema: "https://unpkg.com/@lbdremy/holdline@0.5.0/json/knip-report.schema.json",
  ...BODY,
});

const MOVED = JSON.stringify({
  $schema: holdline.parse["knip-report"].url,
  ...BODY,
  findings: [{ file: "src/b.ts", type: "exports", name: 7 }],
});

const CASES = [
  {
    input: "a terminal",
    piped: { kind: "terminal" as const },
    reason: "stdin-terminal",
    says: "terminal",
  },
  { input: "an empty text", piped: text(" \n"), reason: "report-empty", says: "is empty" },
  { input: "text that is not JSON", piped: text("{oops"), reason: "not-json", says: "is not JSON" },
  {
    input: "Knip's JSON reporter",
    piped: text(KNIP_JSON),
    reason: "not-knip-report",
    says: "holds Knip's JSON reporter, which leaves the configuration hints out",
  },
  {
    input: "other JSON",
    piped: text('{"diagnostics":[],"number_of_files":2}'),
    reason: "not-knip-report",
    says: "is JSON but not a Knip report",
  },
  {
    input: "a newer stamp",
    piped: text(NEWER),
    reason: "report-invalid",
    says: "(newer-release): knip-report is stamped 0.5.0; this holdline reads knip-report up to 0.1.0. Upgrade holdline.",
  },
  {
    input: "a field that moved",
    piped: text(MOVED),
    reason: "report-invalid",
    says: "(invalid): knip-report 0.1.0 does not match its shape at findings[0].name",
  },
  {
    input: "an unstamped report",
    piped: text(JSON.stringify(BODY)),
    reason: "report-invalid",
    says: "(unstamped)",
  },
  {
    input: "the report of a run whose configuration failed to load",
    piped: text(holdline.write("knip-report", { ...BODY, configLoadErrors: true })),
    reason: "config-load-errors",
    says: "is the report of a Knip run that could not load a configuration file",
  },
  {
    input: "a missing file",
    piped: { kind: "missing" as const },
    reason: "report-missing",
    says: "does not exist",
  },
  {
    input: "an unreadable file",
    piped: { kind: "unreadable" as const, message: "EISDIR: illegal operation on a directory" },
    reason: "report-unreadable",
    says: "cannot be read (EISDIR: illegal operation on a directory)",
  },
];

/** What stdin can hold: anything but a file's own failures. */
const ON_STDIN = CASES.filter(
  ({ piped }) => piped.kind !== "missing" && piped.kind !== "unreadable",
);

/** What a file can hold: anything but a terminal. */
const IN_A_FILE = CASES.filter(({ piped }) => piped.kind !== "terminal");

/** The refusal of a read; a report read fails the test. */
function refusalOf(read: ReturnType<typeof readReport>): {
  readonly reason: string;
  readonly message: string;
} {
  if (read.ok) {
    throw new Error("the report was read");
  }
  return read.refusal;
}

describe("a report holdline cannot trust", () => {
  test.each(ON_STDIN)(
    "on stdin, $input is $reason, naming stdin and the pipe",
    ({ piped, reason, says }) => {
      const refusal = refusalOf(readReport(STDIN, piped, "init"));
      expect(refusal.reason).toBe(reason);
      expect(refusal.message).toMatch(/^stdin /u);
      expect(refusal.message).toContain(says);
      expect(refusal.message).toContain(`pipe \`${REPORTER}\` into \`holdline knip init\``);
    },
  );

  test.each(IN_A_FILE)(
    "in a file, $input is $reason, naming the file and the reporter writing it",
    ({ piped, reason, says }) => {
      const refusal = refusalOf(readReport(FILE, piped, "check"));
      expect(refusal.reason).toBe(reason);
      expect(refusal.message).toMatch(/^reports\/knip-production\.json /u);
      expect(refusal.message).toContain(says);
      expect(refusal.message).toContain(
        `\`${REPORTER} --output-file reports/knip-production.json\``,
      );
    },
  );

  test("names Knip's JSON reporter on stdin as the surface shows it", () => {
    expect(readReport(STDIN, text(KNIP_JSON), "check")).toStrictEqual({
      ok: false,
      refusal: {
        reason: "not-knip-report",
        message: `stdin holds Knip's JSON reporter, which leaves the configuration hints out: pipe \`${REPORTER}\` into \`holdline knip check\``,
      },
    });
  });

  test.each(["findings", "reported", "hints"])(
    "reads a report meant as one by its key %s, so that a field that moved is named",
    (key) => {
      const refusal = refusalOf(readReport(STDIN, text(JSON.stringify({ [key]: [] })), "init"));
      expect(refusal.reason).toBe("report-invalid");
    },
  );

  test("reads a report meant as one by its $schema, whatever else it holds", () => {
    const stamped = JSON.stringify({ $schema: holdline.parse["knip-report"].url, issues: [] });
    const refusal = refusalOf(readReport(STDIN, text(stamped), "init"));
    expect(refusal.reason).toBe("report-invalid");
    expect(refusal.message).toContain("(invalid)");
  });
});

describe("a report holdline's reporter wrote", () => {
  test("is read, from stdin or a file", () => {
    expect(readReport(STDIN, text(REPORT), "init")).toStrictEqual({ ok: true, report: BODY });
    expect(readReport(FILE, text(REPORT), "init")).toStrictEqual({ ok: true, report: BODY });
  });
});
