/**
 * Finds the column that actually scrolls the page.
 *
 * The app shell puts one scrollport inside the rounded content card
 * (`ContentCardViewport`), and the window itself never scrolls. Anything that
 * asks about the reader's place — a ruler, a sentinel, a composer that follows
 * the live end — has to answer against that column rather than the window.
 *
 * The `main` fallback keeps the helper usable in isolated stories and older
 * test fixtures.
 *
 * @param element - An element inside the page.
 * @returns The scrolling content viewport, if one exists.
 */
export const scrollportOf = (element: Element | null): HTMLElement | null =>
  element?.closest<HTMLElement>('[data-main-scroll]') ??
  element?.closest<HTMLElement>('main') ??
  null;
