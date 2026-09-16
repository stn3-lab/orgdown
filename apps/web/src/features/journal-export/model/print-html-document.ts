/**
 * Printing a rendered document (`F-OI-001` AC5).
 *
 * The PDF an export produces is the browser's own: printing lays the text out,
 * keeps links clickable and lets the user name the file. Two things are easy to
 * get wrong and are therefore owned here.
 *
 * The window has to be opened *before* the entries are read. `window.open` only
 * works while the click that asked for it is still recent, and reading a
 * directory takes long enough to lose that; so {@link openPrintWindow} is
 * called synchronously and the content is written afterwards.
 *
 * Closing and focusing are part of the sequence for the same boring reason:
 * some browsers print the wrong document, or nothing at all, without them.
 */

/** The slice of a print target this module uses, so tests can supply their own. */
export interface PrintTarget {
  readonly document: {
    write(html: string): void;
    close(): void;
  };
  focus(): void;
  print(): void;
  close(): void;
}

/**
 * Opens a blank window to print into.
 * @returns The window, or `null` when the browser refused to open one.
 */
export const openPrintWindow = (): PrintTarget | null =>
  window.open('', '_blank') as PrintTarget | null;

/**
 * Writes a document into an open window and asks the browser to print it.
 *
 * @param target - The window {@link openPrintWindow} returned.
 * @param html - A complete HTML document.
 */
export const printHtmlDocument = (target: PrintTarget, html: string): void => {
  target.document.write(html);
  target.document.close();
  target.focus();
  target.print();
};
