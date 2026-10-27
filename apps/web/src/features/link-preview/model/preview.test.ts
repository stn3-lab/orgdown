import { describe, expect, it } from 'vitest';
import { excerptOf, placePreview, previewTargetOf, PREVIEW_MAX_LINES } from './preview';

describe('previewTargetOf', () => {
  it('reads an internal reference as something to show', () => {
    expect(previewTargetOf({ kind: 'internal', reference: 'orgdown://note/reading-notes' })).toEqual({
      kind: 'note',
      id: 'reading-notes',
    });
    expect(
      previewTargetOf({ kind: 'internal', reference: 'orgdown://journal/2026-09-14-0912' }),
    ).toEqual({ kind: 'journal', id: '2026-09-14-0912' });
  });

  it('shows the document, not the section', () => {
    // A document does not begin at its fourth heading, and the card is a look at
    // the whole thing.
    expect(
      previewTargetOf({ kind: 'internal', reference: 'orgdown://note/reading-notes#summary' }),
    ).toEqual({ kind: 'note', id: 'reading-notes' });
  });

  it('has nothing to show for anything that is not ours', () => {
    expect(previewTargetOf({ kind: 'external', href: 'https://example.com' })).toBeNull();
    expect(previewTargetOf({ kind: 'file', path: 'journal/attachments/a.png' })).toBeNull();
    expect(previewTargetOf(null)).toBeNull();
    expect(previewTargetOf({ kind: 'internal', reference: 'orgdown://nonsense/x' })).toBeNull();
  });
});

describe('excerptOf', () => {
  it('starts at the first thing that was written', () => {
    expect(excerptOf('\n\n  \n第一个念头\n第二行').text).toBe('第一个念头\n第二行');
  });

  it('stops at the limit, and says so', () => {
    const text = Array.from({ length: PREVIEW_MAX_LINES + 3 }, (_, index) => `第 ${index} 行`).join(
      '\n',
    );
    const excerpt = excerptOf(text);

    expect(excerpt.text.split('\n')).toHaveLength(PREVIEW_MAX_LINES);
    expect(excerpt.truncated).toBe(true);
  });

  it('does not call a trailing blank line "more"', () => {
    // The blank line at the end of a captured entry is the gap before the next
    // one, not content the reader is missing.
    expect(excerptOf('一句话\n\n').truncated).toBe(false);
  });

  it('caps one enormous paragraph by characters, not only by lines', () => {
    const excerpt = excerptOf('字'.repeat(2_000));

    expect(excerpt.truncated).toBe(true);
    expect(excerpt.text.length).toBeLessThanOrEqual(500);
  });

  it('has nothing to say about a document that is empty', () => {
    expect(excerptOf('')).toEqual({ text: '', truncated: false });
    expect(excerptOf('\n\n')).toEqual({ text: '', truncated: false });
  });

  it('does not say the title’s own line twice', () => {
    /*
     * An entry is titled by its first line and a note by a keyword. The card
     * draws the title itself, so the entry's opening line is not repeated under
     * it — and the note's body, which never contained the title, is untouched.
     */
    expect(excerptOf('复盘：准时了\n第二行才是正文', '复盘：准时了').text).toBe('第二行才是正文');
    expect(excerptOf('第一段\n第二段', '阅读文稿').text).toBe('第一段\n第二段');
  });
});

describe('placePreview', () => {
  const viewport = { top: 0, left: 0, width: 1_000, height: 800 };
  const card = { top: 0, left: 0, width: 320, height: 200 };

  it('hangs below the link it belongs to', () => {
    const placed = placePreview({ top: 100, left: 200, width: 60, height: 20 }, card, viewport);

    expect(placed).toEqual({ top: 128, left: 200, above: false });
  });

  it('goes above the link when the window has no room below', () => {
    const placed = placePreview({ top: 700, left: 200, width: 60, height: 20 }, card, viewport);

    expect(placed.above).toBe(true);
    expect(placed.top).toBe(492);
  });

  it('is pulled back inside the window when the link is near its edge', () => {
    expect(placePreview({ top: 100, left: 950, width: 40, height: 20 }, card, viewport).left).toBe(
      668,
    );
    expect(placePreview({ top: 100, left: 2, width: 40, height: 20 }, card, viewport).left).toBe(12);
  });

  it('keeps the card on screen even when it fits nowhere', () => {
    // A card taller than the window is going to overflow whatever we do; the one
    // thing it must not do is start above the top edge, where the first line —
    // the title — would be the part that is lost.
    const placed = placePreview(
      { top: 0, left: 100, width: 40, height: 10 },
      { top: 0, left: 0, width: 320, height: 900 },
      viewport,
    );

    expect(placed.top).toBe(18);
    expect(placed.above).toBe(false);
  });
});
