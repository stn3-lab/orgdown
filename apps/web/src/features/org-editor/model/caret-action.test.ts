import { describe, expect, it } from 'vitest';
import { caretActionAt } from './caret-action';

/** Where a caret stands, as an offset into `text`. */
const at = (text: string, needle: string, shift = 0): number => {
  const start = text.indexOf(needle);
  if (start === -1) {
    throw new Error(`missing ${needle}`);
  }
  return start + shift;
};

describe('caretActionAt', () => {
  it('says nothing for prose', () => {
    expect(caretActionAt('just a thought', 6)).toBeNull();
  });

  it('finds the link the caret is written inside', () => {
    const text = 'read [[https://example.com][docs]] today';

    expect(caretActionAt(text, at(text, 'docs', 1))).toEqual({
      kind: 'link',
      action: { kind: 'external', href: 'https://example.com' },
    });
  });

  /*
   * Edges count, the same rule `linkAtOffset` gives a click: a caret after the
   * closing bracket is still on the link, so the action does not flicker while
   * the writer moves past it.
   */
  it('counts the bracket after the link', () => {
    const text = 'see [[https://example.com]] now';
    const end = at(text, 'https://example.com') + 'https://example.com'.length + 2;

    expect(caretActionAt(text, end)).toMatchObject({ kind: 'link' });
    expect(caretActionAt(text, end + 1)).toBeNull();
  });

  it('reads a bare name as a document to open', () => {
    const text = 'see [[Reading notes]] later';

    expect(caretActionAt(text, at(text, 'Reading', 2))).toEqual({
      kind: 'link',
      action: { kind: 'name', name: 'Reading notes' },
    });
  });

  /*
   * A name this document claimed with `#+NAME:` is a place in this document
   * (`ADR-0018`), not another note — the link is text to write around, and the
   * `((name))` beside it is the thing that goes there.
   */
  it('leaves a name this document claimed alone', () => {
    const text = '#+NAME: interval\nsee [[interval]] there';

    expect(caretActionAt(text, at(text, '[[interval]]', 4))).toBeNull();
  });

  it('will not follow a link target the application refuses', () => {
    const text = 'see [[javascript:alert(1)]] there';

    expect(caretActionAt(text, at(text, 'javascript', 2))).toBeNull();
  });

  it('finds the block reference the caret is written inside', () => {
    const text = 'before\nquoting ((interval)) after';

    expect(caretActionAt(text, at(text, 'interval', 3))).toEqual({
      kind: 'block',
      name: 'interval',
    });
  });

  it('reads only the line the caret is on', () => {
    const text = 'see [[note]]\nand ((block))';

    expect(caretActionAt(text, at(text, 'block', 1))).toEqual({
      kind: 'block',
      name: 'block',
    });
    expect(caretActionAt(text, at(text, 'note', 1))).toEqual({
      kind: 'link',
      action: { kind: 'name', name: 'note' },
    });
  });

  it('says nothing for an offset outside the document', () => {
    expect(caretActionAt('text', -1)).toBeNull();
    expect(caretActionAt('text', 5)).toBeNull();
  });
});
