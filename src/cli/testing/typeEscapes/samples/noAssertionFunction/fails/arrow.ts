// An arrow function asserting its argument.
export const assertPresent = (value: string | undefined): asserts value => {
  if (value === undefined) {
    throw new TypeError("The value is absent.");
  }
};
