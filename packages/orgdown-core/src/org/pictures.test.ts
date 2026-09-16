import { describe, expect, it } from 'vitest';
import { picturesInText } from './pictures.ts';

/**
 * Which links in a document are pictures (`F-OE-008` US5, `ADR-0251`).
 *
 * A board draws a card for each of these, so what counts is exactly the shape a
 * person writes when they paste a screenshot into the board's text.
 */

describe('the pictures a document points at', () => {
  it('reads a file link that names an image, with the name it was given', () => {
    expect(picturesInText('- [[file:journal/attachments/a.png][去年的封面]]')).toEqual([
      { path: 'journal/attachments/a.png', label: '去年的封面', line: 0 },
    ]);
  });

  it('falls back to the file name when the link wrote no label', () => {
    // The stored name is often a UUID, which is nobody's word for the picture.
    expect(picturesInText('[[file:journal/attachments/9f3a.png]]')).toEqual([
      { path: 'journal/attachments/9f3a.png', label: '9f3a.png', line: 0 },
    ]);
  });

  it('leaves the other media and everything else to their own decisions', () => {
    const text = [
      '- [[file:journal/attachments/voice.m4a]]',
      '- [[file:journal/attachments/paper.pdf]]',
      '- [[file:notes/other.org][另一篇]]',
      '- [[https://example.com/a.png][网上的一张]]',
      '- [[间隔重复]]',
    ].join('\n');

    expect(picturesInText(text)).toEqual([]);
  });

  it('reads a picture written twice as one card, at its first line', () => {
    const text = [
      '前言',
      '- [[file:journal/attachments/a.webp]]',
      '中间',
      '- [[file:journal/attachments/a.webp][又提了一次]]',
    ].join('\n');

    expect(picturesInText(text)).toEqual([
      { path: 'journal/attachments/a.webp', label: 'a.webp', line: 1 },
    ]);
  });

  it('knows an image by its extension, case and all', () => {
    expect(picturesInText('[[file:a/photo.PNG]]')[0]?.path).toBe('a/photo.PNG');
    expect(picturesInText('[[file:a/photo.txt]]')).toEqual([]);
  });
});
