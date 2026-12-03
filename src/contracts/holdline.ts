// holdline's own formats, the ones the holdline/schemas door exposes and the command line writes and
// reads. None yet: each adapter's spec adds its formats here (oxlint-baseline, knip-baseline,
// check-answer, oxlint-report, knip-report).
import { defineFormats } from "./formats.js";

export const holdline = defineFormats(() => ({ written: {}, read: {} }));
