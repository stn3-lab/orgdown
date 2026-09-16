import { describe, expect, it } from 'vitest';
import { insertAtCaret, spacedSnippet } from './insert-at-caret';

describe('insertAtCaret', () => {
  it('inserts where the caret is', () => {
    // The caret lands after the space that was added, so typing continues
    // where the insertion ended rather than against it.
    expect(insertAtCaret('前后', 1, 1, 'X')).toEqual({ text: '前 X 后', caret: 4 });
  });

  it('replaces the selection it was given', () => {
    expect(insertAtCaret('换成这个', 0, 4, 'X')).toEqual({ text: 'X', caret: 1 });
  });

  it('does not run into the words around it', () => {
    // A link that ends up glued to a word is no longer a link in Org.
    expect(insertAtCaret('前缀', 2, 2, '[[file:a.png]]').text).toBe('前缀 [[file:a.png]]');
    expect(insertAtCaret('后缀', 0, 0, '[[file:a.png]]').text).toBe('[[file:a.png]] 后缀');
  });

  it('adds nothing when the neighbours are already whitespace or edges', () => {
    expect(insertAtCaret('前 ', 2, 2, 'X').text).toBe('前 X');
    expect(insertAtCaret(' 后', 0, 0, 'X').text).toBe('X 后');
    expect(insertAtCaret('', 0, 0, 'X')).toEqual({ text: 'X', caret: 1 });
  });
});

describe('spacedSnippet', () => {
  /*
   * The same rule, for a caller that does not hold the text: the note editor
   * hands the snippet to CodeMirror, which owns the document and its undo
   * history (`ADR-0080`). Extracting it is what keeps the two paths from
   * disagreeing about whether a link needs a space.
   */
  it('separates a snippet from the words it lands between', () => {
    expect(spacedSnippet('前', '后', '[[file:a.png]]')).toBe(' [[file:a.png]] ');
  });

  it('adds nothing where the neighbour is already whitespace or an edge', () => {
    expect(spacedSnippet('前 ', '后', 'X')).toBe('X ');
    expect(spacedSnippet('前', ' 后', 'X')).toBe(' X');
    expect(spacedSnippet('', '', 'X')).toBe('X');
  });
});
