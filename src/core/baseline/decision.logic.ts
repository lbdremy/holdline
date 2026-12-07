// The shapes every tool's module of the core shares: why a run gives no verdict (a refusal), and what
// a use case decides (a decision). Each tool names its own reasons and its own answer.

/** Why a run gives no verdict: its reason, and the sentence a person reads. */
export interface Refusal<R extends string> {
  readonly reason: R;
  readonly message: string;
}

/** What a use case decides: the answer, and the baseline's text to write (`null`: write nothing). */
export interface Decision<A> {
  readonly answer: A;
  readonly write: string | null;
}
