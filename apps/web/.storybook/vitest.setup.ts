import '@testing-library/jest-dom';
import * as a11yAddonAnnotations from "@storybook/addon-a11y/preview";
import { setProjectAnnotations } from '@storybook/react-vite';
import { configure } from '@testing-library/react';
import * as projectAnnotations from './preview';

/*
 * Testing Library's own one-second wait assumes an idle machine, and this suite
 * is nearly a hundred files of jsdom: a page that has to resolve a workspace,
 * import a dataset and seed a carrier is quick on its own and not quick when
 * twenty other files are doing the same thing. A load-induced timeout in an
 * unrelated file reads as a broken build, so the ceiling is `testTimeout`'s
 * (`apps/web/vite.config.ts`), and it is a ceiling rather than a budget.
 */
configure({ asyncUtilTimeout: 5_000 });

// This is an important step to apply the right configuration when testing your stories.
// More info at: https://storybook.js.org/docs/api/portable-stories/portable-stories-vitest#setprojectannotations
setProjectAnnotations([a11yAddonAnnotations, projectAnnotations]);

/*
 * jsdom implements no layout, so CodeMirror's measuring code throws when it asks
 * a range for its rectangles and the editor never finishes initialising.
 * Reporting empty rectangles is enough for the editor to work in tests; anything
 * that genuinely depends on geometry cannot be verified here and belongs in a
 * browser.
 */
if (typeof Range !== 'undefined') {
  const emptyRects = {
    length: 0,
    item: () => null,
    *[Symbol.iterator]() {
      // No rectangles to iterate.
    },
  } as unknown as DOMRectList;

  Range.prototype.getClientRects = () => emptyRects;
  Range.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0);
}

/*
 * jsdom exposes requestAnimationFrame but never runs it unless the environment
 * was created for visual rendering, so CodeMirror schedules its view update and
 * waits forever — the last typed character never reaches the document.
 * Providing a frame that actually fires keeps the editor's timing honest
 * instead of racing it.
 */
globalThis.requestAnimationFrame = (callback) =>
  setTimeout(() => callback(performance.now()), 0) as unknown as number;
globalThis.cancelAnimationFrame = (handle) => clearTimeout(handle);

/*
 * jsdom has no pointer capture at all, and the canvas, the block drag and the
 * calendar's time grid all take it — a gesture that spans the whole window has
 * to be captured by the element it started on. Remembering the pointer per
 * element is enough for the handlers: what is verified here is which element
 * the gesture was given to, not where the operating system sent it.
 */
if (typeof Element !== 'undefined' && Element.prototype.setPointerCapture === undefined) {
  Element.prototype.setPointerCapture = function setPointerCapture(): void {
    // Nothing to do: jsdom delivers every pointer event to the element it hits.
  };
  Element.prototype.releasePointerCapture = function releasePointerCapture(): void {
    // The counterpart above, for the same reason.
  };
  Element.prototype.hasPointerCapture = function hasPointerCapture(): boolean {
    return false;
  };
}
