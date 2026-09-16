import { describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { foldable } from '@codemirror/language';
import { orgFolding } from './folding';

/**
 * Builds an editor state over the given text.
 * @param text - Document text.
 * @returns The state, with folding configured.
 */
const stateOver = (text: string): EditorState =>
  EditorState.create({ doc: text, extensions: [...orgFolding()] });

/**
 * Asks what folds at a line.
 * @param text - Document text.
 * @param line - One-based line number.
 * @returns The fold range, or `null`.
 */
const foldAt = (text: string, line: number) => {
  const state = stateOver(text);
  const target = state.doc.line(line);
  return foldable(state, target.from, target.to);
};

describe('folding by heading', () => {
  const outline = [
    '* Work',
    'the body of work',
    '** A child',
    'its body',
    '* Home',
    'the body of home',
  ].join('\n');

  it('hides a heading\u2019s whole subtree, children included', () => {
    const range = foldAt(outline, 1);

    // From the end of the heading to the end of its last descendant.
    expect(range).not.toBeNull();
    const state = stateOver(outline);
    const from = state.doc.line(1).to;
    const to = state.doc.line(4).to;
    expect(range).toEqual({ from, to });
  });

  it('folds a heading with no children over its own body', () => {
    const state = stateOver(outline);

    expect(foldAt(outline, 5)).toEqual({
      from: state.doc.line(5).to,
      to: state.doc.line(6).to,
    });
  });

  it('does not offer to fold a heading with nothing under it', () => {
    // A marker that hides nothing is worse than no marker.
    expect(foldAt('* Empty\n* Next\nbody', 1)).toBeNull();
  });

  it('does not offer to fold prose', () => {
    expect(foldAt('just\ntext', 1)).toBeNull();
  });

  it('folds an entry\u2019s own headings, which is where they usually are', () => {
    const entry = ['记一件小事', '* 要点', '- 第一条', '- 第二条'].join('\n');
    const state = stateOver(entry);

    expect(foldAt(entry, 2)).toEqual({
      from: state.doc.line(2).to,
      to: state.doc.line(4).to,
    });
  });
});

describe('folding by drawer', () => {
  it('hides a drawer\u2019s body and leaves its markers in place', () => {
    const note = [
      '* TODO Ship it',
      '  :LOGBOOK:',
      '  - State "DONE" from "TODO"',
      '  - and back again',
      '  :END:',
      'prose',
    ].join('\n');
    const state = stateOver(note);

    // Where it starts and where it stops stay on screen: a folded drawer that
    // hid `:END:` would look like it swallowed the rest of the note.
    expect(foldAt(note, 2)).toEqual({
      from: state.doc.line(2).to,
      to: state.doc.line(5).from,
    });
  });

  it('folds a properties drawer too', () => {
    const note = ['* Heading', ':PROPERTIES:', ':ID: x', ':END:', 'body'].join('\n');
    const state = stateOver(note);

    expect(foldAt(note, 2)).toEqual({
      from: state.doc.line(2).to,
      to: state.doc.line(4).from,
    });
  });

  it('does not offer to fold a drawer nobody closed', () => {
    // Folding to the end of the file would hide text nobody meant to hide.
    expect(foldAt([':LOGBOOK:', 'no end in sight'].join('\n'), 1)).toBeNull();
  });

  it('does not offer to fold an empty drawer', () => {
    expect(foldAt([':LOGBOOK:', ':END:'].join('\n'), 1)).toBeNull();
  });
});
