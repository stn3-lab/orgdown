import { describe, expect, it } from 'vitest';
import { readDocumentCover } from './cover.ts';

/*
 * A cover is a picture a document names (`ADR-0199`). What is read is the path
 * every other attachment reference is read by, and what is kept for the case
 * where the bytes cannot be found is the label a picture in the text would
 * keep — the author's description, or the picture's own name.
 */
describe('reading a cover', () => {
  it('takes the path out of a link, with `file:` dropped', () => {
    expect(readDocumentCover('#+COVER: [[file:journal/attachments/封面.png]]')).toEqual({
      path: 'journal/attachments/封面.png',
      label: '封面.png',
    });
  });

  it('keeps the link’s own description as the label', () => {
    expect(
      readDocumentCover('#+COVER: [[file:journal/attachments/a.png][去年那一本]]'),
    ).toEqual({ path: 'journal/attachments/a.png', label: '去年那一本' });
  });

  it('reads a bare path, quoted or not', () => {
    expect(readDocumentCover('#+COVER: "notes/a.png"')).toEqual({
      path: 'notes/a.png',
      label: 'a.png',
    });
    expect(readDocumentCover('#+COVER: notes/b.jpg')).toEqual({
      path: 'notes/b.jpg',
      label: 'b.jpg',
    });
  });

  it('reads a link that carries no `file:` scheme', () => {
    expect(readDocumentCover('#+COVER: [[attachments/c.png]]')).toEqual({
      path: 'attachments/c.png',
      label: 'c.png',
    });
  });

  it('takes the first line when a document writes more than one', () => {
    expect(readDocumentCover('#+COVER: a.png\n#+COVER: b.png')?.path).toBe('a.png');
  });

  it('says nothing about a document that names no cover', () => {
    expect(readDocumentCover('#+TITLE: 没有封面\n\n正文。\n')).toBeNull();
  });

  it('is not a cover when the keyword names nothing', () => {
    // `#+COVER:` with an empty value is a keyword waiting to be filled in, not
    // a request that the application pick a picture (`ADR-0199`).
    expect(readDocumentCover('#+COVER:   ')).toBeNull();
  });

  it('is read wherever the line stands, like every other file keyword', () => {
    expect(readDocumentCover('* 一节\n\n#+COVER: a.png\n\n正文。\n')?.path).toBe('a.png');
  });
});
