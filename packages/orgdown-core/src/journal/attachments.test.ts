import { describe, expect, it } from 'vitest';
import {
  attachmentLink,
  attachmentPath,
  attachmentPathsIn,
  mediaKindOf,
} from './attachments.ts';

describe('attachmentPath', () => {
  it('names a new file after the attachment, not after an entry', () => {
    expect(attachmentPath('0f5c-11', 'png')).toBe('journal/attachments/0f5c-11.png');
    expect(attachmentPath('0f5c-11', '.PNG')).toBe('journal/attachments/0f5c-11.png');
  });

  it('refuses anything that could escape the workspace or the format', () => {
    expect(() => attachmentPath('0f5c', '../etc/passwd')).toThrow();
    expect(() => attachmentPath('0f5c', '')).toThrow();
    expect(() => attachmentPath('../../x', 'png')).toThrow();
  });
});

describe('attachmentLink', () => {
  it('writes a plain Org file link, which Emacs can follow too', () => {
    expect(attachmentLink('journal/attachments/a.png')).toBe(
      '[[file:journal/attachments/a.png]]',
    );
  });

  it('keeps the name the user dropped, as the link description', () => {
    // The stored name is an identifier; the description is what a reader sees.
    expect(attachmentLink('journal/attachments/8a1b.pdf', '讲义.pdf')).toBe(
      '[[file:journal/attachments/8a1b.pdf][讲义.pdf]]',
    );
    expect(attachmentLink('journal/attachments/8a1b.pdf', '   ')).toBe(
      '[[file:journal/attachments/8a1b.pdf]]',
    );
  });
});

describe('mediaKindOf', () => {
  it('knows what can be shown inline', () => {
    expect(mediaKindOf('journal/attachments/a.png')).toBe('image');
    expect(mediaKindOf('journal/attachments/a.JPG')).toBe('image');
    expect(mediaKindOf('journal/attachments/voice.m4a')).toBe('audio');
    expect(mediaKindOf('journal/attachments/clip.mp4')).toBe('video');
    // A paper is a document, and the one non-medium a note draws in place.
    expect(mediaKindOf('journal/attachments/paper.pdf')).toBe('pdf');
  });

  it('leaves everything else alone', () => {
    expect(mediaKindOf('journal/attachments/notes.org')).toBeNull();
    expect(mediaKindOf('journal/attachments/handout.docx')).toBeNull();
    expect(mediaKindOf('journal/attachments/noextension')).toBeNull();
    expect(mediaKindOf('.png')).toBeNull();
  });

  it('believes a media type that says pdf', () => {
    // A downloaded paper is often named without an extension.
    expect(mediaKindOf('journal/attachments/download', 'application/pdf')).toBe('pdf');
    expect(mediaKindOf('journal/attachments/download', 'application/pdf; charset=binary')).toBe(
      'pdf',
    );
    // Any other application type is left to the name.
    expect(mediaKindOf('journal/attachments/handout.docx', 'application/msword')).toBeNull();
  });

  it('believes the media type over the extension when the two disagree', () => {
    // A recording made in a browser is `audio/webm`; WebM is also a video
    // container, so the extension alone would draw the wrong element.
    expect(mediaKindOf('journal/attachments/voice.webm', 'audio/webm')).toBe('audio');
    expect(mediaKindOf('journal/attachments/clip.webm', 'video/webm')).toBe('video');
    expect(mediaKindOf('journal/attachments/shot', 'image/png')).toBe('image');
    // Unknown or unhelpful types leave the decision to the name.
    expect(mediaKindOf('journal/attachments/voice.webm', 'application/octet-stream')).toBe('video');
  });
});

describe('attachmentPathsIn', () => {
  it('finds what the text points at', () => {
    const content = [
      '看到这样一张图',
      '[[file:journal/attachments/a.png]]',
      '- 还有语音：[[file:journal/attachments/voice.m4a][录音]]',
    ].join('\n');

    expect(attachmentPathsIn(content)).toEqual([
      'journal/attachments/a.png',
      'journal/attachments/voice.m4a',
    ]);
  });

  it('collapses a file mentioned twice, and ignores what is not a file link', () => {
    const content =
      '[[file:journal/attachments/a.png]] 和 [[file:journal/attachments/a.png]]' +
      ' 以及 [[https://example.test/a.png]]';

    expect(attachmentPathsIn(content)).toEqual(['journal/attachments/a.png']);
  });
});
