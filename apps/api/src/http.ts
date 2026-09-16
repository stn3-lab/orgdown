/**
 * The shape every handler answers with.
 *
 * Handlers decide *what* happened; the HTTP layer decides how to say it. That
 * split is what lets the interesting logic be tested without a socket.
 */
export interface HandlerResult {
  readonly status: number;
  readonly body: unknown;
}
