import { useEffect, useState } from 'react';
import { classifyLink } from '@/shared/lib/org/classify-link';
import { useOpenLink } from '@/shared/lib/org/use-open-link';
import { usePreviewDocument } from '../hooks/use-preview-document';
import LinkPreviewCard from './LinkPreviewCard';

/**
 * How long the pointer rests on a link before its preview appears.
 *
 * A preview that appeared the instant the pointer crossed a link would flash on
 * every mouse movement across a paragraph of references. A quarter of a second
 * is long enough to be a decision and short enough not to feel like waiting.
 */
const SHOW_DELAY_MS = 260;

/** How long the pointer may be off a link before its preview goes. */
const HIDE_DELAY_MS = 140;

/** The attribute a surface puts on a link it wants previewed. */
const LINK_ATTRIBUTE = 'data-org-link';

/**
 * The attribute that says which surface a link was drawn by.
 *
 * Only the editor needs one, and it needs it because of a rule: Obsidian's own
 * documentation is explicit that previewing a link *while editing* takes a
 * modifier — "to preview a page while in Editing view, press `Ctrl` (or `Cmd` on
 * macOS) while hovering the cursor over the link" (R39). Reading a note takes no
 * such thing, because nothing is being typed.
 */
const SURFACE_ATTRIBUTE = 'data-org-surface';

/** One link being pointed at, before the delay has passed. */
interface Candidate {
  readonly reference: string;
  readonly anchor: Element;
  readonly fromEditor: boolean;
}

/** The link a preview is currently shown for. */
interface Shown {
  readonly reference: string;
  readonly anchor: Element;
  readonly fromEditor: boolean;
}

/**
 * Hover previews, for every link in the window (`ADR-0056`).
 *
 * One listener rather than a handler per link, because "the pointer is resting
 * on a link" is a fact about the window and not about the component that drew
 * the link: the timeline, a note, a chat answer and the editor all get previews
 * from here, and a surface only has to mark its links with
 * `data-org-link="<reference>"`.
 *
 * The events that end a preview are all of the ways the pointer can stop asking:
 * leaving the link, scrolling the page out from under the card, pressing Escape,
 * letting go of the modifier that opened it, or clicking the card to go there.
 *
 * @returns The card while a preview is up, and nothing otherwise.
 */
const LinkPreviewLayer = () => {
  const open = useOpenLink();
  const [shown, setShown] = useState<Shown | null>(null);
  const preview = usePreviewDocument(shown?.reference ?? null);

  useEffect(() => {
    let showTimer: ReturnType<typeof setTimeout> | null = null;
    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    let candidate: Candidate | null = null;
    let current: Shown | null = null;

    const cancelShow = (): void => {
      if (showTimer !== null) {
        clearTimeout(showTimer);
        showTimer = null;
      }
    };
    const cancelHide = (): void => {
      if (hideTimer !== null) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
    };
    const reveal = (next: Candidate): void => {
      cancelShow();
      cancelHide();
      current = next;
      setShown(next);
    };
    const dismiss = (): void => {
      cancelShow();
      cancelHide();
      candidate = null;
      current = null;
      setShown(null);
    };
    const scheduleHide = (): void => {
      cancelHide();
      /*
       * The grace period is for the pointer on its way into the card: leaving a
       * link is not leaving the preview, and a card that vanished on the way in
       * could never be read, let alone clicked.
       */
      hideTimer = setTimeout(() => {
        hideTimer = null;
        candidate = null;
        current = null;
        setShown(null);
      }, HIDE_DELAY_MS);
    };

    const onPointerOver = (event: PointerEvent): void => {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      if (target.closest('[data-org-preview]') !== null) {
        // The pointer reached the card: it is still asking the same question.
        cancelHide();
        return;
      }

      const link = target.closest(`[${LINK_ATTRIBUTE}]`);
      const reference = link?.getAttribute(LINK_ATTRIBUTE) ?? '';
      if (link === null || reference === '') {
        return;
      }
      if (candidate?.anchor === link) {
        // Still the same link: moving inside it is not a new question.
        cancelHide();
        return;
      }

      const fromEditor = link.closest(`[${SURFACE_ATTRIBUTE}="editor"]`) !== null;
      candidate = { reference, anchor: link, fromEditor };
      cancelShow();
      cancelHide();
      if (fromEditor && !(event.ctrlKey || event.metaKey)) {
        // Editing needs the modifier (`ADR-0056` §2, R39); nothing is scheduled.
        return;
      }
      showTimer = setTimeout(() => {
        showTimer = null;
        if (candidate !== null) {
          reveal(candidate);
        }
      }, SHOW_DELAY_MS);
    };

    const onPointerOut = (event: PointerEvent): void => {
      const related = event.relatedTarget;
      if (
        related instanceof Element &&
        (related.closest('[data-org-preview]') !== null || related === candidate?.anchor)
      ) {
        return;
      }
      candidate = null;
      cancelShow();
      if (current !== null) {
        scheduleHide();
      }
    };

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        dismiss();
        return;
      }
      /*
       * Holding the modifier *after* the pointer is already resting on a link
       * is the same request as arriving with it held, and the order is a
       * coincidence of how the hand moved.
       */
      if (candidate?.fromEditor === true && (event.ctrlKey || event.metaKey)) {
        reveal(candidate);
      }
    };

    const onKeyUp = (event: KeyboardEvent): void => {
      if (event.key !== 'Control' && event.key !== 'Meta') {
        return;
      }
      /*
       * The modifier was the whole reason this preview exists: letting go of it
       * means the user stopped asking. A preview opened by reading a note has
       * nothing to do with the keyboard and stays.
       */
      if (current?.fromEditor === true) {
        dismiss();
      }
    };

    const onScrollOrResize = (): void => {
      // The card is placed once, from where the link was; once the page moves,
      // it is pointing at nothing.
      dismiss();
    };

    const onClick = (event: MouseEvent): void => {
      const target = event.target;
      if (!(target instanceof Element) || target.closest('[data-org-preview]') === null) {
        return;
      }
      const reference = current?.reference ?? '';
      dismiss();
      if (reference !== '') {
        open(classifyLink(reference));
      }
    };

    document.addEventListener('pointerover', onPointerOver);
    document.addEventListener('pointerout', onPointerOut);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    document.addEventListener('click', onClick);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);

    return () => {
      cancelShow();
      cancelHide();
      document.removeEventListener('pointerover', onPointerOver);
      document.removeEventListener('pointerout', onPointerOut);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('click', onClick);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [open]);

  if (shown === null || preview === null) {
    return null;
  }
  return <LinkPreviewCard anchor={shown.anchor} preview={preview} />;
};

export default LinkPreviewLayer;
