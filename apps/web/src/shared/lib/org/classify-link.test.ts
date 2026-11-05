import { describe, expect, it } from 'vitest';
import { classifyLink } from './classify-link';

describe('classifyLink', () => {
  it('recognises a workspace reference', () => {
    expect(classifyLink('orgdown://note/reading')).toEqual({
      kind: 'internal',
      reference: 'orgdown://note/reading',
    });
  });

  it('reads a bare target as a name, and leaves the document to decide', () => {
    /*
     * `ADR-0151`: a name is not yet a destination — a `#+NAME:` block of the
     * document it was written in wins it (`ADR-0018`), and a note of that name
     * is the fallback. The caller holds the document, so the caller decides.
     */
    expect(classifyLink('间隔重复')).toEqual({ kind: 'name', name: '间隔重复' });
    expect(classifyLink('Reading notes')).toEqual({ kind: 'name', name: 'Reading notes' });
  });

  it('leaves the other bare targets to their own syntax', () => {
    // Org's internal forms and paths mean something else, and stay text here.
    expect(classifyLink('*Headline search')).toBeNull();
    expect(classifyLink('#custom-id')).toBeNull();
    expect(classifyLink('attachments/diagram.png')).toBeNull();
  });

  it('recognises document-relative file links', () => {
    expect(classifyLink('file:image.png')).toEqual({ kind: 'file', path: 'image.png' });
    expect(classifyLink('file:./assets/image.png')).toEqual({
      kind: 'file',
      path: './assets/image.png',
    });
    expect(classifyLink('file:../shared/image.png')).toEqual({
      kind: 'file',
      path: '../shared/image.png',
    });
  });

  it('recognises web and mail targets', () => {
    expect(classifyLink('https://example.com')).toEqual({
      kind: 'external',
      href: 'https://example.com',
    });
    expect(classifyLink('mailto:someone@example.com')).toEqual({
      kind: 'external',
      href: 'mailto:someone@example.com',
    });
  });

  it('refuses schemes that could execute', () => {
    // The whole point of the allow-list: an Org file is user data, and user data
    // becomes a live link the moment it is rendered.
    expect(classifyLink('javascript:alert(1)')).toBeNull();
    expect(classifyLink('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(classifyLink('file:///etc/passwd')).toBeNull();
  });

  it('leaves relative targets alone', () => {
    // Meaningful in an export, page-replacing in the application.
    expect(classifyLink('notes/reading.org')).toBeNull();
    expect(classifyLink('')).toBeNull();
  });

  it('does not care about case, which a hand-typed link varies', () => {
    expect(classifyLink('OrgDown://Note/Reading')).toEqual({
      kind: 'internal',
      reference: 'OrgDown://Note/Reading',
    });
  });
});
