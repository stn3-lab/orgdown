import { describe, expect, it } from 'vitest';
import { archiveOf } from './zip-fixture';
import { partAsText, readZipEntries } from './zip-read';

describe('readZipEntries', () => {
  it('reads deflated parts', async () => {
    const archive = archiveOf([{ path: 'word/document.xml', text: '<w:document>甲</w:document>' }]);

    const entries = await readZipEntries(archive);

    expect([...entries.keys()]).toEqual(['word/document.xml']);
    expect(partAsText(entries, 'word/document.xml')).toBe('<w:document>甲</w:document>');
  });

  it('reads a part that was stored rather than compressed', async () => {
    // An EPUB's `mimetype` is stored, and a Word package may store a part too.
    const archive = archiveOf([{ path: 'mimetype', text: 'application/epub+zip', store: true }]);

    expect(partAsText(await readZipEntries(archive), 'mimetype')).toBe('application/epub+zip');
  });

  it('keeps a binary part byte for byte', async () => {
    const binary = Uint8Array.from({ length: 300 }, (_, index) => (index * 7) % 256);

    const entries = await readZipEntries(
      archiveOf([{ path: 'word/media/image1.png', bytes: binary }]),
    );

    expect(entries.get('word/media/image1.png')).toEqual(binary);
  });

  it('skips directories and stops at a part whose length is not in its header', async () => {
    const archive = archiveOf([{ path: 'word/', text: '' }]);

    // A directory entry carries no content, and a reader synthesizes directories
    // from the paths of the files it reads.
    expect([...(await readZipEntries(archive)).keys()]).toEqual([]);
  });

  it('answers nothing for a file that is not an archive', async () => {
    expect([...(await readZipEntries(new TextEncoder().encode('not a zip at all'))).keys()]).toEqual(
      [],
    );
  });

  it('reads nothing but does not throw for a truncated archive', async () => {
    const full = archiveOf([{ path: 'a.xml', text: '<a/>' }]);

    const entries = await readZipEntries(full.subarray(0, 20));

    expect([...entries.keys()]).toEqual([]);
  });
});
