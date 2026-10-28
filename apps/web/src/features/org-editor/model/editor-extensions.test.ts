import { afterEach, describe, expect, it, vi } from 'vitest';
import { cursorPageDown } from '@codemirror/commands';
import { EditorView, keymap } from '@codemirror/view';
import type { LinkAction } from '@/shared/lib/org/classify-link';
import {
  ORG_EDITOR_THEME,
  orgDecorations,
  orgEditorExtensions,
  type OrgEditorCallbacks,
} from './editor-extensions';
import { WidgetHost } from './widget-host';

/**
 * Builds a bare editor over the given document.
 * @param doc - Initial text.
 * @param callbacks - Callbacks to install.
 * @returns The view, which the caller must destroy.
 */
const viewWith = (doc: string, callbacks: Partial<OrgEditorCallbacks>): EditorView =>
  new EditorView({
    doc,
    extensions: [
      ...orgEditorExtensions(
        () => ({ onSave: () => undefined, onCancel: () => undefined, ...callbacks }),
        // Source mode: these tests are about what the editor does with the
        // text, and a view that hides characters would only be in the way.
        orgDecorations('source', { host: new WidgetHost(), canDrawAttachments: false }),
      ),
    ],
  });

/**
 * Puts the pointer on a character offset.
 *
 * jsdom has no layout, so the editor cannot turn coordinates into a position by
 * itself; everything after that point is the code under test.
 *
 * @param view - Editor view.
 * @param position - Document offset the click should land on.
 */
const clickAt = (view: EditorView, position: number): void => {
  (view as unknown as { posAtCoords: () => number }).posAtCoords = () => position;
};

/**
 * Dispatches a click on the editor's content.
 *
 * What the handler *does* is observable here; that it also suppresses the
 * caret move is not — CodeMirror wraps the event on its way in, so
 * `defaultPrevented` never lands on the object the test dispatched.
 *
 * @param view - Editor view.
 * @param init - Modifier keys for the click.
 */
const click = (view: EditorView, init: MouseEventInit): void => {
  view.contentDOM.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, ...init }));
};

const views: EditorView[] = [];

/**
 * Sends one key to the editor, the way the keyboard does (`ADR-0220`).
 *
 * jsdom reports no platform, so CodeMirror treats this as a machine where `Mod`
 * is `Ctrl` — which is why the keys below are written `Ctrl+…`. What is under
 * test is that the binding exists at all: the editor installed only its own
 * vocabulary, and a note could not be navigated with `PageDown` or
 * `Ctrl+End` at all.
 *
 * @param view - Editor view.
 * @param key - The key, e.g. `End` or `Backspace`.
 * @param init - Which modifiers were held.
 */
const pressKey = (view: EditorView, key: string, init: KeyboardEventInit = {}): void => {
  view.contentDOM.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }),
  );
};

describe('the keys a text field has', () => {
  it('moves the caret to the end of the document with Ctrl+End', () => {
    const view = viewWith('第一行\n第二行\n第三行', {});
    views.push(view);
    view.dispatch({ selection: { anchor: 0 } });

    pressKey(view, 'End', { ctrlKey: true });

    expect(view.state.selection.main.head).toBe(view.state.doc.length);
  });

  it('moves the caret to the start of the document with Ctrl+Home', () => {
    const view = viewWith('第一行\n第二行\n第三行', {});
    views.push(view);
    view.dispatch({ selection: { anchor: view.state.doc.length } });

    pressKey(view, 'Home', { ctrlKey: true });

    expect(view.state.selection.main.head).toBe(0);
  });

  it('deletes the word before the caret with Ctrl+Backspace', () => {
    const view = viewWith('alpha beta gamma', {});
    views.push(view);
    view.dispatch({ selection: { anchor: view.state.doc.length } });

    pressKey(view, 'Backspace', { ctrlKey: true });

    expect(view.state.doc.toString()).toBe('alpha beta ');
  });

  it('selects the whole note with Ctrl+A', () => {
    const view = viewWith('第一行\n第二行', {});
    views.push(view);
    view.dispatch({ selection: { anchor: 2 } });

    pressKey(view, 'a', { ctrlKey: true });

    const { from, to } = view.state.selection.main;
    expect([from, to]).toEqual([0, view.state.doc.length]);
  });

  it('binds the page keys even though jsdom cannot measure a page', () => {
    /*
     * jsdom has no layout, so `PageDown` cannot be *observed* here: what is
     * checked is that the command is bound at all, and the real behaviour is
     * measured in `scripts/editor-keys-probe.mjs` on the packaged application.
     */
    const view = viewWith('一\n二\n三', {});
    views.push(view);
    const bound = view.state
      .facet(keymap)
      .flat()
      .some((binding) => binding.run === cursorPageDown);

    expect(bound).toBe(true);
  });
});

describe('the editor’s own theme', () => {
  it('draws the writing in the reading face, at the document’s own size', () => {
    /*
     * CodeMirror's base theme draws `.cm-content` in `monospace`, which is a
     * default nobody chose: measured in the running app, the same sentence
     * changed face and rhythm when the note was opened for writing
     * (`ADR-0055`). Mist gives the document itself the reading face, so writing
     * looks like reading. The rule is asserted here, not in a screenshot,
     * because it is a decision about the text rather than about a pixel.
     */
    const content = (ORG_EDITOR_THEME as Record<string, Record<string, string>>)['.cm-content'];

    expect(content?.fontFamily).toBe('var(--font-content-serif)');
    expect(content?.fontSize).toBe('var(--text-content)');
    // The document's own leading, not the interface's: reading is looser.
    expect(content?.lineHeight).toBe('var(--text-content--line-height)');
  });
});

afterEach(() => {
  for (const view of views.splice(0)) {
    view.destroy();
  }
  vi.restoreAllMocks();
});

describe('modifier-click on a link', () => {
  it('hands an internal reference to the caller', () => {
    const opened: LinkAction[] = [];
    const view = viewWith('see [[orgdown://note/reading][notes]]', {
      onOpenLink: (action) => opened.push(action),
    });
    views.push(view);
    clickAt(view, 10);

    click(view, { metaKey: true });

    expect(opened).toEqual([{ kind: 'internal', reference: 'orgdown://note/reading' }]);
  });

  it('hands a web link to the caller too, so one place decides about tabs', () => {
    const opened: LinkAction[] = [];
    const view = viewWith('see [[https://example.com][example]]', {
      onOpenLink: (action) => opened.push(action),
    });
    views.push(view);
    clickAt(view, 10);

    click(view, { ctrlKey: true });

    expect(opened).toEqual([{ kind: 'external', href: 'https://example.com' }]);
  });

  it('hands a bare name over as the note it names', () => {
    /*
     * `ADR-0151`: a vault written in Emacs is full of `[[间隔重复]]`, and the
     * caller gets the same reference every other surface hands it — one spelling
     * of "that note", wherever the link was written.
     */
    const opened: LinkAction[] = [];
    const view = viewWith('见 [[间隔重复]]', { onOpenLink: (action) => opened.push(action) });
    views.push(view);
    clickAt(view, 4);

    click(view, { metaKey: true });

    expect(opened).toEqual([{ kind: 'internal', reference: 'orgdown://note/间隔重复' }]);
  });

  it('leaves a name this document’s own block took', () => {
    /*
     * `ADR-0018`: `#+NAME: 间隔重复` owns the name, so the link points at a block
     * that is already on screen. A modifier-click there is just a click — it
     * must not navigate away from the document being edited.
     */
    const opened: LinkAction[] = [];
    const view = viewWith(['#+NAME: 间隔重复', '| 表 |', '', '见 [[间隔重复]]'].join('\n'), {
      onOpenLink: (action) => opened.push(action),
    });
    views.push(view);
    clickAt(view, 28);

    click(view, { metaKey: true });

    expect(opened).toEqual([]);
  });

  it('leaves a plain click alone, because that is how the caret moves', () => {
    const opened: LinkAction[] = [];
    const view = viewWith('see [[orgdown://note/reading][notes]]', {
      onOpenLink: (action) => opened.push(action),
    });
    views.push(view);
    clickAt(view, 10);

    click(view, {});

    expect(opened).toEqual([]);
  });

  it('leaves a modifier-click away from a link alone', () => {
    const opened: LinkAction[] = [];
    const view = viewWith('see [[orgdown://note/reading][notes]]', {
      onOpenLink: (action) => opened.push(action),
    });
    views.push(view);
    clickAt(view, 1);

    click(view, { metaKey: true });

    expect(opened).toEqual([]);
  });

  it('does nothing at all when nobody is listening', () => {
    const view = viewWith('see [[orgdown://note/reading][notes]]', {});
    views.push(view);
    clickAt(view, 10);

    click(view, { metaKey: true });

    expect(view.state.doc.toString()).toBe('see [[orgdown://note/reading][notes]]');
  });
});
