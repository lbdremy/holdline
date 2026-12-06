// The words every tool's answer is written with, whatever the baseline.

/** `count` and its noun, in the singular or the plural. */
export const counted = (count: number, singular: string, plural: string): string =>
  `${count} ${count === 1 ? singular : plural}`;
