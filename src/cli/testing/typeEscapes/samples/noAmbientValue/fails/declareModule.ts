// A value declared in a module augmentation.
// The augmentation claims the package exports a value it does not define.
import type { TaskMeta } from "vitest";

declare module "vitest" {
  export const typeEscapesSampleSuite: string;
}

export type SuiteMeta = TaskMeta;
