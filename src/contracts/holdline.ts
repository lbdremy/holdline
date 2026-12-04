// holdline's own formats, the ones the holdline/schemas door exposes and the command line writes and
// reads: the Oxlint baseline and the commands' answer, written and stamped, and Oxlint's report,
// read. Each adapter's spec adds its formats here (knip-baseline and knip-report next).
import { checkAnswer } from "./checkAnswer.js";
import { defineFormats } from "./formats.js";
import { oxlintBaseline } from "./oxlintBaseline.js";
import { oxlintReport } from "./oxlintReport.js";

export const holdline = defineFormats((kit) => ({
  written: {
    "oxlint-baseline": kit.written(oxlintBaseline),
    "check-answer": kit.written(checkAnswer),
  },
  read: { "oxlint-report": kit.read(oxlintReport) },
}));
