import { describe, expect, it } from 'vitest';
import type { EditorView } from '@codemirror/view';
import { focusedEditor, forgetFocusedEditor, rememberFocusedEditor } from './focused-editor';

/** A stand-in for a view: the module only ever compares and returns it. */
const view = (): EditorView => ({}) as EditorView;

describe('the editor a window-level command acts on', () => {
  it('is the one the user was last in', () => {
    const first = view();
    const second = view();

    rememberFocusedEditor(first);
    expect(focusedEditor()).toBe(first);

    /*
     * Not "which element has focus now": opening the command palette moves the
     * focus, and the command it runs still means the document being written
     * (`ADR-0062`).
     */
    rememberFocusedEditor(second);
    expect(focusedEditor()).toBe(second);
  });

  it('is forgotten when that editor goes away', () => {
    const gone = view();
    const standing = view();

    rememberFocusedEditor(gone);
    forgetFocusedEditor(gone);
    expect(focusedEditor()).toBeNull();

    // Forgetting somebody else's editor must not forget the current one: two
    // editors unmount in whatever order React decides.
    rememberFocusedEditor(standing);
    forgetFocusedEditor(gone);
    expect(focusedEditor()).toBe(standing);

    rememberFocusedEditor(null);
  });
});
