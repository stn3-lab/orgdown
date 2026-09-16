import { describe, expect, it } from 'vitest';
import { filesFromDataTransfer, isFileDrag } from './dropped-files';

/** A drag payload holding the given files. */
const carrying = (...files: readonly File[]) => ({
  files: {
    length: files.length,
    item: (index: number) => files[index] ?? null,
  },
  types: files.length > 0 ? ['Files'] : ['text/plain'],
});

const file = (name: string, type: string): File =>
  new File([new Uint8Array([1, 2, 3])], name, { type });

describe('isFileDrag', () => {
  it('recognises a drag carrying files', () => {
    expect(isFileDrag(carrying(file('a.png', 'image/png')))).toBe(true);
  });

  it('recognises one before the files can be read', () => {
    // During `dragover` most browsers expose only the type list.
    expect(isFileDrag({ files: { length: 0, item: () => null }, types: ['Files'] })).toBe(true);
  });

  it('leaves every other drag alone', () => {
    // Dragging text into the editor must keep working as it did before.
    expect(isFileDrag({ files: { length: 0, item: () => null }, types: ['text/plain'] })).toBe(
      false,
    );
    expect(isFileDrag(null)).toBe(false);
    expect(isFileDrag(undefined)).toBe(false);
  });
});

describe('filesFromDataTransfer', () => {
  it('reads the files a drop carried, in order', () => {
    const files = filesFromDataTransfer(
      carrying(file('a.png', 'image/png'), file('b.m4a', 'audio/mp4')),
    );

    expect(files.map((entry) => entry.name)).toEqual(['a.png', 'b.m4a']);
  });

  it('reports no files for a drag that has none', () => {
    expect(filesFromDataTransfer({ files: { length: 0, item: () => null } })).toEqual([]);
    expect(filesFromDataTransfer(null)).toEqual([]);
  });
});
