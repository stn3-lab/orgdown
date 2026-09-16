import { afterEach, describe, expect, it } from 'vitest';
import { captureFromSelection } from './capture-seed';

/**
 * Puts markup in the document under test.
 * @param html - Body markup.
 */
const mount = (html: string): void => {
  document.body.innerHTML = html;
};

/**
 * Selects everything inside a node, the way a triple click would.
 * @param node - Node to select.
 */
const selectContents = (node: Node): void => {
  const range = document.createRange();
  range.selectNodeContents(node);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};

const labelFor = (entryId: string): string | null =>
  entryId === 'entry-1' ? '9月13日 09:15' : null;

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  document.body.innerHTML = '';
});

describe('captureFromSelection', () => {
  it('takes the selected text and the entry it was selected in', () => {
    mount('<div data-entry-id="entry-1"><p>间隔重复比死记硬背省时间</p></div>');
    selectContents(document.querySelector('p') as Node);

    expect(captureFromSelection(document, labelFor)).toEqual({
      text: '间隔重复比死记硬背省时间',
      origin: {
        kind: 'document',
        reference: 'orgdown://journal/entry-1',
        label: '9月13日 09:15',
      },
    });
  });

  it('prefills text that came from outside any entry, without inventing a source', () => {
    mount('<p>从别处复制来的句子</p>');
    selectContents(document.querySelector('p') as Node);

    expect(captureFromSelection(document, labelFor)).toEqual({
      text: '从别处复制来的句子',
      origin: null,
    });
  });

  it('records no source when the entry is not loaded, rather than a broken one', () => {
    mount('<div data-entry-id="entry-9"><p>很久以前的记录</p></div>');
    selectContents(document.querySelector('p') as Node);

    expect(captureFromSelection(document, labelFor)).toEqual({
      text: '很久以前的记录',
      origin: null,
    });
  });

  it('trims the selection, so a capture does not start with whitespace', () => {
    mount('<div data-entry-id="entry-1">  想法  </div>');
    selectContents(document.querySelector('div') as Node);

    expect(captureFromSelection(document, labelFor)?.text).toBe('想法');
  });

  it('reports nothing selected as nothing to capture', () => {
    mount('<div data-entry-id="entry-1"><p>安静</p></div>');

    expect(captureFromSelection(document, labelFor)).toBeNull();
  });
});
