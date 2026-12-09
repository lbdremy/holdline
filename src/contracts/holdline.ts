// holdline's own formats, the ones the @lbdremy/holdline/schemas door exposes and the command line writes and
// reads. Written and stamped: the Oxlint baseline and the Oxlint commands' answer, the TypeScript
// configuration's baseline and the tsconfig commands' answer, then the report holdline's Knip
// reporter prints, the Knip baseline and the Knip commands' answer. Read: Oxlint's report, and the
// configuration `tsc --showConfig` prints. Each adapter's spec adds its formats here.
import { checkAnswer } from "./checkAnswer.js";
import { defineFormats } from "./formats.js";
import { knipAnswer } from "./knipAnswer.js";
import { knipBaseline } from "./knipBaseline.js";
import { knipReport } from "./knipReport.js";
import { oxlintBaseline } from "./oxlintBaseline.js";
import { oxlintReport } from "./oxlintReport.js";
import { tsconfigAnswer } from "./tsconfigAnswer.js";
import { tsconfigBaseline } from "./tsconfigBaseline.js";
import { tsconfigResolved } from "./tsconfigResolved.js";

export const holdline = defineFormats((kit) => ({
  written: {
    "oxlint-baseline": kit.written(oxlintBaseline),
    "check-answer": kit.written(checkAnswer),
    "tsconfig-baseline": kit.written(tsconfigBaseline),
    "tsconfig-answer": kit.written(tsconfigAnswer),
    "knip-report": kit.written(knipReport),
    "knip-baseline": kit.written(knipBaseline),
    "knip-answer": kit.written(knipAnswer),
  },
  read: {
    "oxlint-report": kit.read(oxlintReport),
    "tsconfig-resolved": kit.read(tsconfigResolved),
  },
}));
