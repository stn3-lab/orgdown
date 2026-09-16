/**
 * The margin beside the writing (`ADR-0054`, `ADR-0094`, `ADR-0121`).
 *
 * A document's editor keeps a column to the left of the text: the chevron that
 * says a section folds, and the handle that says a block can be picked up. Both
 * are about **arranging a document** — which part of it collapses, which block
 * moves — and on the surfaces that arrange one, that column is where the work
 * happens.
 *
 * Not every surface arranges something. An entry in the timeline is a field in a
 * stream: it is read, clicked, rewritten, and the thing being arranged is the
 * entry itself, by the card's own menu. When such an editor draws the column
 * anyway, the writing starts 28.8px to the right of where the reading started
 * (measured), which is the one thing the two states must not do — the text is
 * the same text (`ADR-0055`), moved sideways by furniture nobody can see.
 */
export interface EditorMarginOptions {
  /**
   * Whether this surface draws the margin.
   *
   * Absent means yes, which is what a note's editor has always done. `false`
   * omits the fold chevrons and the block handles; folding itself stays
   * available from the keyboard, because it is the *column* that costs the
   * indent, not the ability.
   */
  readonly gutters?: boolean | undefined;
}
