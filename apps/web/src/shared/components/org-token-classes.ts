import type { OrgTokenKind } from '@orgdown/orgdown-core';

/**
 * How each Org token looks.
 *
 * Shared by the read-only renderer (`OrgText`) and the editor's syntax
 * highlighting, so a heading cannot be bold in one place and plain in the
 * other. The classes are written as literal strings because Tailwind finds them
 * by scanning source files.
 */
export const ORG_TOKEN_CLASSES: Readonly<Record<OrgTokenKind, string>> = {
  heading: 'font-semibold text-text-primary',
  /*
   * A keyword, a priority and a tag are **values**, and a value reads as one:
   * a small chip in the grouped-background material, in the colour that says
   * what it is (`ADR-0058`). Org's own punctuation around them — the `[#A]`
   * brackets, the `:tag:` colons — is drawn away by the reading surface, and the
   * chip is what is left in its place.
   *
   * Both surfaces share this map, which is the same trade `org-modern` makes
   * inside Emacs (R33): a `TODO` should look like a state, not like a word.
   */
  keyword:
    'rounded-[3px] bg-bg-ui px-1.5 text-label font-semibold text-semantic-todo',
  'keyword-done':
    'rounded-[3px] bg-bg-ui px-1.5 text-label font-semibold text-semantic-done',
  priority:
    'rounded-[3px] bg-bg-ui px-1.5 text-label font-semibold text-semantic-priority-high',
  /*
   * A tag is metadata, but it is still a value rather than punctuation. A
   * hairline-sized token keeps it scannable without letting it compete with the
   * sentence it describes.
   */
  tag: 'rounded-[3px] bg-bg-ui px-1 text-label text-text-secondary',
  link: 'text-brand-primary underline decoration-dotted',
  // A URL typed as itself looks like the link it is (`ADR-0211`).
  'bare-link': 'text-brand-primary underline decoration-dotted',
  // A named block reads like a link, because that is what it is; the spelling
  // around it is what tells the two apart.
  'block-reference': 'text-brand-primary underline decoration-dotted',
  timestamp: 'text-text-secondary',
  code: 'rounded-[3px] bg-bg-ui px-1 font-mono text-small',
  /*
   * Emphasis is the writing, not the punctuation around it, so it is drawn
   * with type rather than with colour (`org-syntax` §5.17).
   */
  'emphasis-bold': 'font-semibold',
  'emphasis-italic': 'italic',
  'emphasis-underline': 'underline',
  'emphasis-strike': 'line-through',
  /*
   * The markers get no emphasis of their own, which is what makes them read as
   * punctuation. The editor keeps them visible — the user is editing the text,
   * and the text is what it says — while the reading surface drops them
   * entirely and shows what they meant.
   */
  'emphasis-marker': 'font-normal text-text-disabled',
  // Org's punctuation, not the writing: present, quiet, never in the way.
  drawer: 'text-text-disabled',
  checkbox: 'text-text-secondary',
  'checkbox-partial': 'text-semantic-todo',
  'checkbox-done': 'text-functional-success',
};

/**
 * The tone a spoken moment is drawn in (`ADR-0257`).
 *
 * The brackets around a stamp are not only punctuation: `<…>` is a moment the
 * agenda will find, `[…]` is a note about one. So a surface that says the moment
 * in words carries that difference instead of dropping it — an active stamp
 * keeps the date tone, and one nothing will act on is drawn quietly. That is
 * what the brackets said, said in the only way a spoken form can say it.
 */
export const SPOKEN_TIMESTAMP_CLASSES = {
  active: ORG_TOKEN_CLASSES.timestamp,
  inactive: 'text-text-disabled',
} as const;
