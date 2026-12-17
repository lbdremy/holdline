// A frozen object and its union type.
// It defines the values at run time.
export const Level = Object.freeze({ Low: "low", High: "high" });
export type LevelValue = (typeof Level)[keyof typeof Level];
