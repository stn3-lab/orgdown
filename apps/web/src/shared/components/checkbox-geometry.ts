/**
 * The one geometry a checkbox has, on both surfaces (`ADR-0289`).
 *
 * A list item with a checkbox is drawn twice: by `OrgText` while it is being
 * read and by `OrgCheckboxWidget` while it is being written. They were two
 * hand-written class lists that had drifted — a different margin on each side,
 * a different vertical pull — so entering and leaving the editor moved the box
 * by a pixel or two and the line with it.
 *
 * The numbers are the ones `ADR-0225` settled: a **14px** box, because that is
 * the size a line of reading wants, inside a **24px** target, because that is
 * the size a finger needs. The target is pulled back by the 5px it adds on each
 * side so the line keeps the rhythm the text around it has, and it is a real
 * box rather than a pseudo-element because an `<input>` is a replaced element
 * and draws no `::after` — the ring would never be painted or hit.
 *
 * Written as whole class names: Tailwind reads the source, so a computed
 * string would produce nothing at all.
 */

/** The box itself: 14px, and the accent the theme gives a checked one. */
export const CHECKBOX_BOX_CLASS = 'h-3.5 w-3.5 cursor-pointer accent-brand-primary';

/**
 * The target around the box: 24px, centred on the line, pulled back by 5px.
 *
 * `align-middle` is what keeps the control on the text's own middle rather than
 * on its baseline, which is where a bare `inline-grid` would put it.
 */
export const CHECKBOX_TARGET_CLASS =
  'relative z-10 -m-[5px] mr-[1px] inline-grid size-6 shrink-0 cursor-pointer place-items-center align-middle';
