import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearNoteUnderPointer,
  markNoteUnderPointer,
  noteDropTarget,
  NOTE_DROP_OVER_ATTRIBUTE,
} from './note-drop-target';

/** An element that stands for a note, the way the tab strip draws one. */
const target = (slug: string): HTMLElement => {
  const element = document.createElement('li');
  element.setAttribute('data-org-note-drop', slug);
  document.body.append(element);
  return element;
};

/** Points the hit test at one element, as a browser would. */
const pointingAt = (element: Element | null): void => {
  document.elementFromPoint = vi.fn(() => element) as unknown as typeof document.elementFromPoint;
};

afterEach(() => {
  clearNoteUnderPointer();
  document.body.innerHTML = '';
  // `elementFromPoint` is jsdom's own; the tests above replace it.
  delete (document as Partial<Document>).elementFromPoint;
});

describe('dropping something on a note', () => {
  it('says which note an element stands for', () => {
    expect(noteDropTarget('读书')).toEqual({ 'data-org-note-drop': '读书' });
  });

  it('finds the note under the pointer, and marks it with what a drop would do', () => {
    const tab = target('读书');
    pointingAt(tab);

    expect(markNoteUnderPointer(10, 10, null)).toBe('读书');
    // A drag within one container moves; Option makes it a copy (`ADR-0112`).
    expect(tab).toHaveAttribute(NOTE_DROP_OVER_ATTRIBUTE, 'move');
    expect(markNoteUnderPointer(10, 10, null, 'copy')).toBe('读书');
    expect(tab).toHaveAttribute(NOTE_DROP_OVER_ATTRIBUTE, 'copy');
  });

  it('unmarks the last one as the pointer moves on', () => {
    const first = target('甲');
    const second = target('乙');

    pointingAt(first);
    expect(markNoteUnderPointer(10, 10, null)).toBe('甲');
    pointingAt(second);
    expect(markNoteUnderPointer(20, 10, null)).toBe('乙');

    // One note is under the pointer at a time, so one note is highlighted.
    expect(first).not.toHaveAttribute(NOTE_DROP_OVER_ATTRIBUTE);
    expect(second).toHaveAttribute(NOTE_DROP_OVER_ATTRIBUTE);
  });

  it('will not carry something to the note it is already in', () => {
    const tab = target('读书');
    pointingAt(tab);

    // The picker offers every note but the one being written; a drag says the
    // same thing by finding nothing at all.
    expect(markNoteUnderPointer(10, 10, '读书')).toBeNull();
    expect(tab).not.toHaveAttribute(NOTE_DROP_OVER_ATTRIBUTE);
  });

  it('says nothing when the pointer is over no note at all', () => {
    const loose = document.createElement('div');
    document.body.append(loose);
    pointingAt(loose);

    expect(markNoteUnderPointer(10, 10, null)).toBeNull();
  });

  it('unmarks on the way out', () => {
    const tab = target('读书');
    pointingAt(tab);
    markNoteUnderPointer(10, 10, null);

    clearNoteUnderPointer();

    expect(tab).not.toHaveAttribute(NOTE_DROP_OVER_ATTRIBUTE);
  });

  it('finds nothing where the environment has no hit test', () => {
    delete (document as Partial<Document>).elementFromPoint;

    expect(markNoteUnderPointer(10, 10, null)).toBeNull();
  });
});
