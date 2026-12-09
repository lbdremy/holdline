// The @lbdremy/holdline/schemas door: what a tool outside holdline needs to read holdline's files and the
// reports holdline reads. It loads `effect` and nothing of the command line.
import { holdline } from "./holdline.js";

export const { formats, parseDocument, parse } = holdline;

export { failureKinds } from "./failure.js";
export type {
  Failed,
  Failure,
  FailureKind,
  Invalid,
  NewerRelease,
  NotJson,
  ReadAsCurrent,
  ReadAsReport,
  ReadAsUpgraded,
  ReadResult,
  UnknownFormat,
  UnknownStamp,
  Unstamped,
  WrittenResult,
} from "./failure.js";
export { isUnknownFact, unknownFact } from "./format.js";
export type {
  FormatDescriptor,
  ReadFormat,
  UnknownFact,
  WrittenFormat,
  WrittenValues,
} from "./format.js";
export type { DocumentResult, ReadFormats, WrittenFormats } from "./formats.js";
