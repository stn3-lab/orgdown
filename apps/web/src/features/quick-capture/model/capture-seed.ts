import { journalReference } from '@orgdown/orgdown-core';

/**
 * Attribute that marks the element an entry is rendered in.
 *
 * The capture command has to answer "which entry was this selected in", and the
 * answer is a DOM question: the entry is whatever element the selection landed
 * inside. Naming the attribute in one place keeps the question and the answer
 * from drifting apart.
 */
export const ENTRY_ID_ATTRIBUTE = 'data-entry-id';

/**
 * Where the text in the box came from.
 *
 * Two kinds, because they behave differently once the user submits: a document
 * becomes `:CAPTURED_FROM:` in the file, while the clipboard is only where the
 * text was picked up — the text itself is the capture, and there is nothing to
 * record about it.
 */
export type CaptureOrigin =
  /** A workspace document, recorded when the capture is submitted. */
  | { readonly kind: 'document'; readonly reference: string; readonly label: string }
  /** The clipboard, read because the user asked for it in settings. */
  | { readonly kind: 'clipboard' };

/** What the capture box opens with. */
export interface CaptureSeed {
  /** Text to prefill: the selection, or `''` for a capture from scratch. */
  readonly text: string;
  /** Where {@link text} came from, or `null` when it came from nowhere in particular. */
  readonly origin: CaptureOrigin | null;
}

/** Whether a node is an element, without depending on the `Element` global. */
const isElement = (node: Node | null): node is Element => node !== null && node.nodeType === 1;

/**
 * Reads the capture the user's selection describes.
 *
 * The in-application half of `US-CI-004.7`: the selection is the content, the
 * entry it landed in is the context, and both are recorded rather than guessed
 * at. A selection that is not inside an entry still becomes a capture — it just
 * has no origin to point back to.
 *
 * @param scope - Document to read the selection from.
 * @param labelFor - Names an entry for the dialog; `null` when it is not loaded.
 * @returns The seed, or `null` when the user has nothing selected.
 */
export const captureFromSelection = (
  scope: Document,
  labelFor: (entryId: string) => string | null,
): CaptureSeed | null => {
  const selection = scope.getSelection();
  const text = selection?.toString().trim() ?? '';
  if (text === '') {
    return null;
  }

  const anchor = selection?.anchorNode ?? null;
  const host = (isElement(anchor) ? anchor : anchor?.parentElement ?? null)?.closest(
    `[${ENTRY_ID_ATTRIBUTE}]`,
  );
  const entryId = host?.getAttribute(ENTRY_ID_ATTRIBUTE) ?? null;
  const label = entryId === null ? null : labelFor(entryId);

  return {
    text,
    origin:
      entryId === null || label === null
        ? null
        : { kind: 'document', reference: journalReference(entryId), label },
  };
};

/**
 * Builds the seed for a capture taken from the clipboard.
 *
 * The text is the capture; where it came from is shown to the user and is not
 * written to the file, because "I copied this" is not a fact about their notes.
 *
 * @param text - Clipboard contents.
 * @returns The seed.
 */
export const clipboardSeed = (text: string): CaptureSeed => ({
  text,
  origin: { kind: 'clipboard' },
});
