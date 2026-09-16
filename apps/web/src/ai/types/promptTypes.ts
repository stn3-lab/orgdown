/**
 * Prompt definitions.
 *
 * AGENTS.md requires every prompt to be a typed module in `src/ai/prompts/`,
 * so a prompt is data with a shape rather than a string buried in a component.
 * The shape exists for two reasons: inputs are checked by the type system, and
 * a version travels with the text so an output can be traced back to the
 * wording that produced it.
 */

/** A prompt that renders itself from typed inputs. */
export interface PromptModule<TInput> {
  /** Stable identifier, matching the file name. */
  readonly id: string;
  /** Bumped whenever the wording changes. */
  readonly version: string;
  /**
   * Renders the prompt.
   * @param input - Values to interpolate.
   * @returns The prompt text to send.
   */
  build(input: TInput): string;
}
