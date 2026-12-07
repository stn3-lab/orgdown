// The shape `fetch` has to have for the bridge clients that inject it in tests.
//
// Each client takes `fetchImpl` so a test can answer without a network. This is
// the smallest surface they use: a method, optional headers, and an optional
// body, answered with something that can report a status and a text body.

/** The shape `fetch` has to have, so tests can answer without a network. */
export type FetchLike = (
  input: string,
  init?: {
    readonly method?: string;
    readonly headers?: Record<string, string>;
    readonly body?: string;
  },
) => Promise<{ readonly ok: boolean; readonly status: number; readonly text: () => Promise<string> }>;
