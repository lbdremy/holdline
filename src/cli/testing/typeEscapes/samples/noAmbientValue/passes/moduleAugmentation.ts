// A module augmentation of types only.
// It adds a field to a type the package declares, and declares no value.
import type { TaskMeta } from "vitest";

declare module "vitest" {
  interface TaskMeta {
    typeEscapesSampleFact?: boolean;
  }
}

export type SampleMeta = TaskMeta;
