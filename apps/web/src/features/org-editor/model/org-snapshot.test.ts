import { describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { orgStructure, structureOf } from './org-structure';
import { snapshotOf } from './org-snapshot';

const stateOver = (doc: string): EditorState =>
  EditorState.create({ doc, extensions: [orgStructure] });

describe('the editor snapshot', () => {
  it('takes note identity from the document metadata, not the path', () => {
    const state = stateOver(
      [
        '#+TITLE: A better title',
        '#+SUBTITLE: Why names are not identity',
        '',
        'Body',
      ].join('\n'),
    );

    const snapshot = snapshotOf(state, 'notes/random-file-name.org');

    expect(snapshot.note).toMatchObject({
      title: 'A better title',
      subtitle: 'Why names are not identity',
      body: 'Body',
    });
  });

  it('names duplicate headings with the same anchors as the core reader', () => {
    const state = stateOver(
      [
        '#+TITLE: Duplicate sections',
        '',
        '* Repeat',
        'First.',
        '* Repeat',
        'Second.',
        '* Repeat',
        'Third.',
      ].join('\n'),
    );

    const snapshot = snapshotOf(state);

    expect(snapshot.outline.map((heading) => heading.anchor)).toEqual([
      'repeat',
      'repeat-2',
      'repeat-3',
    ]);
    expect(snapshot.outline.map((heading) => heading.line)).toEqual([2, 4, 6]);
  });

  it('honours a heading CUSTOM_ID without rebuilding structure for prose edits', () => {
    const before = stateOver(
      [
        '* Named section',
        ':PROPERTIES:',
        ':CUSTOM_ID: stable-name',
        ':END:',
        'Original prose.',
      ].join('\n'),
    );
    const beforeStructure = structureOf(before);
    const proseStart = before.doc.line(5).from;
    const after = before.update({
      changes: { from: proseStart + 8, insert: ' changed' },
    }).state;

    const snapshot = snapshotOf(after);

    const afterStructure = structureOf(after);
    expect(afterStructure.metadata).toBe(beforeStructure.metadata);
    expect(afterStructure.blocks).toBe(beforeStructure.blocks);
    expect(afterStructure.headings).toBe(beforeStructure.headings);
    expect(snapshot.revision).toBe(beforeStructure.revision + 1);
    expect(snapshot.outline[0]).toMatchObject({
      anchor: 'stable-name',
      title: 'Named section',
      line: 0,
    });
    expect(snapshot.source).toContain('Original changed prose.');
  });

  it('reprojects metadata values even when their structure is reused', () => {
    const before = stateOver('#+TITLE: First title\n\nBody');
    const beforeStructure = structureOf(before);
    const titleStart = before.doc.line(1).from + '#+TITLE: '.length;
    const after = before.update({
      changes: { from: titleStart, to: titleStart + 'First'.length, insert: 'Second' },
    }).state;

    const snapshot = snapshotOf(after, 'notes/reading.org');

    expect(structureOf(after).metadata).toBe(beforeStructure.metadata);
    expect(snapshot.note?.title).toBe('Second title');
    expect(snapshot.source).toBe('#+TITLE: Second title\n\nBody');
  });
});
