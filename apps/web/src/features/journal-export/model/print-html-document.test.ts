import { afterEach, describe, expect, it, vi } from 'vitest';
import { openPrintWindow, printHtmlDocument, type PrintTarget } from './print-html-document';

/** A stand-in for the window the export writes into. */
const fakeTarget = () => {
  const calls: string[] = [];
  const target: PrintTarget = {
    document: {
      write: (html) => calls.push(`write:${html}`),
      close: () => calls.push('document.close'),
    },
    focus: () => calls.push('focus'),
    print: () => calls.push('print'),
    close: () => calls.push('close'),
  };
  return { target, calls };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('printHtmlDocument', () => {
  it('writes the document, then prints it', () => {
    const { target, calls } = fakeTarget();

    printHtmlDocument(target, '<p>hello</p>');

    /*
     * The order matters: printing before the document is closed prints a blank
     * page in some browsers, and focusing afterwards leaves the dialog behind
     * whatever window opened it.
     */
    expect(calls).toEqual(['write:<p>hello</p>', 'document.close', 'focus', 'print']);
  });
});

describe('openPrintWindow', () => {
  it('opens a blank window, so the prompt can be written into afterwards', () => {
    const open = vi.fn(() => ({}) as Window);
    vi.stubGlobal('open', open);

    openPrintWindow();

    expect(open).toHaveBeenCalledWith('', '_blank');
  });

  it('answers null when the browser blocks the window', () => {
    vi.stubGlobal(
      'open',
      vi.fn(() => null),
    );

    expect(openPrintWindow()).toBeNull();
  });
});
