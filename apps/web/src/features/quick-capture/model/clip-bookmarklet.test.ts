import { describe, expect, it } from 'vitest';
import { clipBookmarklet, newClipToken } from './clip-bookmarklet';

/**
 * The bookmarklet is a string that can be wrong in ways nobody sees until they
 * are on some other page, so what it *is* is asserted here (`ADR-0249`).
 */

describe('the clip token', () => {
  it('is sixteen bytes written as hex, which is the shape the bridge has', () => {
    expect(newClipToken(new Uint8Array([0, 1, 15, 255]))).toBe('00010fff');
    const fresh = newClipToken(crypto.getRandomValues(new Uint8Array(16)));
    expect(fresh).toMatch(/^[0-9a-f]{32}$/u);
  });
});

describe('the bookmarklet', () => {
  const built = clipBookmarklet('http://127.0.0.1:4317', 'a'.repeat(32));

  it('is one line, because a bookmark address is one line', () => {
    expect(built).not.toContain('\n');
    expect(built.startsWith('javascript:')).toBe(true);
  });

  it('posts this page\u2019s own facts to the bridge, with the token', () => {
    expect(built).toContain("fetch('http://127.0.0.1:4317/clip'");
    expect(built).toContain("'Content-Type':'text/plain'");
    expect(built).toContain(`token:'${'a'.repeat(32)}'`);
    expect(built).toContain('url:location.href');
    expect(built).toContain('title:document.title');
    expect(built).toContain('text:String(getSelection())');
  });

  it('says what happened, because a silent bookmark teaches nobody', () => {
    expect(built).toContain('已经剪藏到 OrgDown');
    expect(built).toContain('没有剪下来');
    expect(built).toContain('够不到 OrgDown');
  });
});
