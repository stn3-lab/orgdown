import { describe, expect, it } from 'vitest';
import { loneVideoEmbedOf, videoEmbedOf } from './embeds.ts';

describe('videoEmbedOf', () => {
  it('reads the four shapes a YouTube address is pasted in', () => {
    const watch = videoEmbedOf('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    const short = videoEmbedOf('https://youtu.be/dQw4w9WgXcQ');
    const shorts = videoEmbedOf('https://youtube.com/shorts/dQw4w9WgXcQ');
    const embed = videoEmbedOf('https://www.youtube.com/embed/dQw4w9WgXcQ');

    for (const found of [watch, short, shorts, embed]) {
      expect(found?.provider).toBe('youtube');
      expect(found?.id).toBe('dQw4w9WgXcQ');
    }
  });

  it('plays from the no-cookie host, not from the address that was written', () => {
    /*
     * The frame is not the URL: `youtube-nocookie.com` is the host that does not
     * set tracking cookies until playback, and a note must not hand this machine
     * to an advertising network just because it was opened (`ADR-0095`).
     */
    const found = videoEmbedOf('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s');

    expect(found?.frameUrl).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    // The address the reader can open keeps everything that came with it.
    expect(found?.url).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s');
  });

  it('reads Vimeo, including the player host', () => {
    expect(videoEmbedOf('https://vimeo.com/76979871')).toMatchObject({
      provider: 'vimeo',
      id: '76979871',
      frameUrl: 'https://player.vimeo.com/video/76979871',
    });
    expect(videoEmbedOf('https://player.vimeo.com/video/76979871')?.id).toBe('76979871');
  });

  it('refuses anything that is not a video it knows', () => {
    expect(videoEmbedOf('')).toBeNull();
    expect(videoEmbedOf('https://example.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    // A lookalike host is not the host.
    expect(videoEmbedOf('https://notyoutube.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(videoEmbedOf('https://youtube.com/watch?v=short')).toBeNull();
    expect(videoEmbedOf('javascript:alert(1)')).toBeNull();
    expect(videoEmbedOf('data:text/html,<iframe>')).toBeNull();
    expect(videoEmbedOf('https://vimeo.com/not-a-number')).toBeNull();
    expect(videoEmbedOf('see https://youtu.be/dQw4w9WgXcQ')).toBeNull();
  });
});

describe('loneVideoEmbedOf', () => {
  it('reads a line that is nothing but the address', () => {
    expect(loneVideoEmbedOf('https://youtu.be/dQw4w9WgXcQ')?.id).toBe('dQw4w9WgXcQ');
    // A trailing space is how a line ends, not part of what it says.
    expect(loneVideoEmbedOf('https://youtu.be/dQw4w9WgXcQ ')?.id).toBe('dQw4w9WgXcQ');
  });

  it('leaves a link inside a sentence alone', () => {
    // Turning it into a player would rewrite the sentence it is part of.
    expect(loneVideoEmbedOf('这个值得一看：https://youtu.be/dQw4w9WgXcQ')).toBeNull();
    expect(loneVideoEmbedOf('[[https://youtu.be/dQw4w9WgXcQ][标题]]')).toBeNull();
    expect(loneVideoEmbedOf('')).toBeNull();
  });

  it('leaves an indented address alone, because it is inside something', () => {
    expect(loneVideoEmbedOf('  https://youtu.be/dQw4w9WgXcQ')).toBeNull();
    expect(loneVideoEmbedOf('\thttps://youtu.be/dQw4w9WgXcQ')).toBeNull();
  });
});
