import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  isStorableAttachment,
  MAX_ATTACHMENT_BYTES,
  refusalFor,
  refusalSentence,
} from './storable-attachment';

describe('isStorableAttachment', () => {
  it('stores media the interface can show', () => {
    expect(isStorableAttachment({ type: 'image/png', size: 1024 })).toBe(true);
    expect(isStorableAttachment({ type: 'audio/mp4', size: 1024 })).toBe(true);
    expect(isStorableAttachment({ type: 'video/webm', size: 1024 })).toBe(true);
    expect(isStorableAttachment({ type: 'application/pdf', size: 1024 })).toBe(true);
  });

  it('leaves other pastes to the browser', () => {
    expect(isStorableAttachment({ type: 'text/plain', size: 10 })).toBe(false);
    expect(isStorableAttachment({ type: 'application/zip', size: 10 })).toBe(false);
    expect(isStorableAttachment({ size: 10 })).toBe(false);
  });

  it('refuses something that would turn a capture into a wait', () => {
    expect(isStorableAttachment({ type: 'video/mp4', size: MAX_ATTACHMENT_BYTES + 1 })).toBe(false);
    expect(isStorableAttachment({ type: 'image/png', size: 0 })).toBe(false);
  });
});

describe('refusalFor', () => {
  it('says why, not only whether', () => {
    /*
     * `ADR-0145`: the rule and its explanation are one function, so a surface
     * cannot refuse a file and describe it as something else. The name comes
     * along because "这些文件" leaves somebody looking at three of them.
     */
    expect(refusalFor({ name: 'clip.mov', type: 'video/quicktime', size: 60 * 1024 * 1024 })).toEqual(
      { name: 'clip.mov', kind: 'too-large', size: 60 * 1024 * 1024 },
    );
    expect(refusalFor({ name: 'notes.docx', type: 'application/msword', size: 10 })).toEqual({
      name: 'notes.docx',
      kind: 'unsupported',
      size: 10,
    });
    expect(refusalFor({ name: '空.png', type: 'image/png', size: 0 })?.kind).toBe('empty');
    // A file the rule takes has no reason to give.
    expect(refusalFor({ name: 'shot.png', type: 'image/png', size: 1024 })).toBeNull();
    // A file with no name is still a file somebody can be told about.
    expect(refusalFor({ type: 'text/plain', size: 10 })?.name).toBe('这个文件');
  });
});

describe('formatBytes', () => {
  it('writes a size a person can judge', () => {
    expect(formatBytes(900)).toBe('900 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(64 * 1024)).toBe('64 KB');
    expect(formatBytes(1.5 * 1024 * 1024)).toBe('1.5 MB');
    expect(formatBytes(MAX_ATTACHMENT_BYTES)).toBe('25 MB');
  });
});

describe('refusalSentence', () => {
  it('names the file when there is one', () => {
    expect(
      refusalSentence([{ name: 'clip.mov', kind: 'too-large', size: 60 * 1024 * 1024 }]),
    ).toBe('没有收下「clip.mov」：太大了（60 MB，上限 25 MB）。');
    expect(refusalSentence([{ name: 'notes.docx', kind: 'unsupported', size: 10 }])).toBe(
      '没有收下「notes.docx」：这种类型不收（只收图片、音频、视频与 PDF）。',
    );
    expect(refusalSentence([{ name: '空.png', kind: 'empty', size: 0 }])).toBe(
      '没有收下「空.png」：它是空的。',
    );
  });

  it('counts the reasons when there are several, and stops naming them', () => {
    // A list of thirty names is not an explanation (`ADR-0145`).
    expect(
      refusalSentence([
        { name: 'a.mov', kind: 'too-large', size: 60 * 1024 * 1024 },
        { name: 'b.mov', kind: 'too-large', size: 60 * 1024 * 1024 },
        { name: 'c.zip', kind: 'unsupported', size: 10 },
        { name: 'd.zip', kind: 'unsupported', size: 10 },
      ]),
    ).toBe('没有收下 4 个文件：2 个太大、2 个类型不收（a.mov、b.mov、c.zip 等）。');

    // Nothing refused is nothing to say.
    expect(refusalSentence([])).toBeNull();
  });
});
