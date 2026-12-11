// An arrow function returning its argument, checked.
export const present = (value: string | undefined): string => {
  if (value === undefined) {
    throw new TypeError("The value is absent.");
  }
  return value;
};
