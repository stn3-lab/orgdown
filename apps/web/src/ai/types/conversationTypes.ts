/**
 * The shape of a conversation with a local agent (`F-IA-007`).
 *
 * Kept beside the prompt types because both sides need it: the prompt renders
 * the transcript, and the feature that stores it reads it back. Neither is
 * allowed to own the other's type.
 */

/** One turn in a conversation about a piece of text. */
export interface ConversationTurn {
  /** Who produced the text. */
  readonly role: 'user' | 'agent';
  /** What was said, verbatim. */
  readonly text: string;
  /**
   * Id of the agent that answered, when a turn came from one.
   *
   * Here because `F-IA-007` AC-US1-10 asks the interface to say which model is
   * in play — with `ADR-0008` that means which of the user's own agents replied.
   */
  readonly agent?: string;
}
