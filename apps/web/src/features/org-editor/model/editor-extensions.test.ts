import { afterEach, describe, expect, it, vi } from 'vitest';
import { cursorPageDown } from '@codemirror/commands';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import type { LinkAction } from '@/shared/lib/org/classify-link';
import {
  ORG_EDITOR_THEME,
  inlineSourceExpansion,
  orgDecorations,
  orgEditorExtensions,
  type OrgEditorCallbacks,
} from './editor-extensions';
import { orgStructure } from './org-structure';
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
 * Builds editor state without a view.
 *
 * State fields are computed when the state is created, so this exercises block
 * decoration construction even when jsdom has no layout.
 *
 * @param doc - Initial text.
 * @returns The initialized editor state.
 */
const stateWith = (doc: string): EditorState =>
  EditorState.create({
    doc,
    extensions: [
      orgStructure,
      orgDecorations('live', {
        host: new WidgetHost(),
        canDrawAttachments: false,
        drawMetadata: true,
      }),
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

  it('lets authored blank lines own heading rhythm', () => {
    const theme = ORG_EDITOR_THEME as Record<string, Record<string, string>>;

    expect(theme['.cm-line']?.padding).toBe('0.08em 0');
    /*
     * CodeMirror's height map measures a line's border box, not its margins.
     * Vertical margins make pointer placement drift after scrolling because the
     * painted line and the measured line no longer share a coordinate.
     */
    expect(theme['.cm-org-heading']?.paddingTop).toBe('0');
    expect(theme['.cm-org-heading']?.paddingBottom).toBe('0');
    expect(theme['.cm-org-heading']?.color).toBe('var(--app-text-primary)');
    expect(theme['.cm-org-heading']?.fontWeight).toBe('700');
    expect(theme['.cm-org-heading']?.marginTop).toBeUndefined();
    expect(theme['.cm-org-heading']?.marginBottom).toBeUndefined();
    expect(theme['.cm-org-heading-gap-before']?.paddingTop).toBe('0.62em');
    expect(theme['.cm-org-heading-gap-after']?.paddingBottom).toBe('0.28em');
  });

  it('keeps heading stars in a width-preserving slot', () => {
    const theme = ORG_EDITOR_THEME as Record<string, Record<string, string>>;

    expect(theme['.cm-org-heading-prefix']?.display).toBe('inline-block');
    expect(theme['.cm-org-heading-prefix']?.fontFamily).toBe(
      'var(--font-content-mono)',
    );
    expect(theme['.cm-org-heading-prefix']?.fontSize).toBe(
      'var(--text-content)',
    );
    expect(theme['.cm-org-heading-prefix']?.tabSize).toBe('4');
    expect(theme['.cm-org-heading-prefix']?.width).toBe(
      'calc(var(--org-heading-prefix-cells) * var(--org-heading-prefix-cell))',
    );
    expect(theme['.cm-org-heading-prefix']?.marginLeft).toBeUndefined();
  });

  it('gives every section one fixed body-sized step', () => {
    const theme = ORG_EDITOR_THEME as Record<string, Record<string, string>>;

    expect(
      Object.keys(theme).filter((selector) => selector.includes('cm-org-section-level')),
    ).toEqual([
      '.cm-org-section-level-1',
      '.cm-org-section-level-2',
      '.cm-org-section-level-3',
      '.cm-org-section-level-4',
      '.cm-org-section-level-5',
      '.cm-org-section-level-6',
    ]);
    expect(theme['.cm-org-section-level-2']?.paddingLeft).toBe(
      'calc(var(--org-section-body-base, 0px) + var(--org-section-indent-step, 0px))',
    );
    expect(theme['.cm-org-section-level-2']?.['--org-section-indent']).toBe(
      'calc(var(--org-section-body-base, 0px) + var(--org-section-indent-step, 0px))',
    );
    expect(theme['.cm-org-section-level-1']?.paddingLeft).toBe(
      'var(--org-section-body-base, 0px)',
    );
    expect(theme['.cm-org-fold']?.opacity).toBe('0');
    expect(theme['.cm-org-grip']?.opacity).toBe('0');
    expect(
      theme['.cm-foldGutter .cm-gutterElement, .cm-org-blockGutter .cm-gutterElement']
        ?.alignItems,
    ).toBe('flex-start');
    expect(theme['.cm-org-fold']?.marginTop).toContain(
      'var(--org-gutter-line-height',
    );
    expect(theme['.cm-org-grip']?.marginTop).toContain(
      'var(--org-gutter-line-height',
    );
    expect(theme['.cm-org-gutter-line']?.['--org-gutter-line-height']).toBe(
      'var(--text-content--line-height)',
    );
    expect(
      theme['.cm-org-gutter-line-heading-2']?.['--org-gutter-line-height'],
    ).toBe('calc(var(--text-content) * 1.18 * 1.529)');
    expect(
      theme['.cm-org-gutter-line-heading-2']?.['--org-gutter-padding-top'],
    ).toBe('0px');
    expect(
      theme['.cm-org-gutter-gap-before']?.['--org-gutter-padding-top'],
    ).toBe('calc(var(--org-gutter-heading-size, var(--text-content)) * 0.62)');
    expect(
      theme[
        '&[data-org-gutters="false"] .cm-foldGutter, &[data-org-gutters="false"] .cm-org-blockGutter'
      ]?.display,
    ).toBe('none');
  });

  it('gives metadata and block source their own reading scales', () => {
    const theme = ORG_EDITOR_THEME as Record<string, Record<string, string>>;

    expect(theme['.cm-org-inline-source-preamble']?.fontSize).toBe(
      'var(--text-caption)',
    );
    expect(theme['.cm-org-inline-source-drawer']?.fontSize).toBe(
      'var(--text-caption)',
    );
    expect(theme['.cm-org-inline-source-block']?.fontSize).toBe('var(--text-small)');
    expect(theme['.cm-org-inline-source-block']?.paddingLeft).toBeUndefined();
    expect(theme['.cm-org-inline-source-body']?.backgroundColor).toBe('transparent');
    expect(theme['.cm-org-inline-source-first']?.borderTop).toBeUndefined();
    expect(theme['.cm-org-inline-source-last']?.paddingBottom).toBe('0.36rem');
    expect(
      theme['.cm-org-inline-source-drawer.cm-org-inline-source-last']?.paddingBottom,
    ).toBeUndefined();
    expect(
      theme['.cm-org-source-region.cm-org-inline-source-last::before']?.borderBottom,
    ).toBe('1px var(--app-source-frame-border-style) var(--app-border-default)');
    expect(theme['.cm-org-source-region::before']?.borderLeft).toBe(
      '1px var(--app-source-frame-border-style) var(--app-border-default)',
    );
    expect(theme['.cm-org-source-region::before']?.borderRight).toBe(
      '1px var(--app-source-frame-border-style) var(--app-border-default)',
    );
    expect(
      theme['.cm-org-source-region.cm-org-inline-source-first::before']?.borderTop,
    ).toBe('1px var(--app-source-frame-border-style) var(--app-border-default)');
    expect(
      theme['.cm-org-source-region.cm-org-inline-source-drawer.cm-org-inline-source-last::before']
        ?.bottom,
    ).toBe('50%');
    expect(theme['.cm-scroller']?.marginRight).toBe('-0.75rem');
    expect(theme['.cm-content']?.marginRight).toBe('0.75rem');
    expect(theme['.cm-org-source-region::before']?.right).toBe('-0.75rem');
    expect(theme['.cm-org-source-region::before']?.left).toBe(
      'calc(var(--org-section-indent, 0px) - 0.75rem)',
    );
    expect(theme['.cm-org-source-chip']?.height).toBe(
      'var(--app-source-chip-height)',
    );
    expect(theme['.cm-org-source-region-marker']?.backgroundColor).toBe(
      'var(--app-bg-content)',
    );
    expect(theme['.cm-org-source-region-marker']?.backgroundImage).toBe('none');
    expect(theme['.cm-org-source-region-marker']?.boxShadow).toBe(
      '2rem 0 0 var(--app-bg-content)',
    );
    expect(theme['.cm-org-source-region-marker']?.marginLeft).toBe('-0.4rem');
    expect(theme['.cm-org-source-region-marker']?.padding).toBe('0 0.4rem');
    expect(theme['.cm-org-source-region-end-marker']?.backgroundColor).toBe(
      'var(--app-bg-content)',
    );
    expect(theme['.cm-org-source-region-end-marker']?.backgroundImage).toBe('none');
    expect(theme['.cm-org-source-region-end-marker']?.boxShadow).toBe(
      '2rem 0 0 var(--app-bg-content)',
    );
    expect(theme['.cm-org-source-toggle-anchor']?.position).toBe('relative');
    expect(theme['.cm-org-source-toggle-anchor']?.zIndex).toBe('2');
    expect(theme['.cm-org-collapsed-source-header']?.marginLeft).toBe('-0.4rem');
    expect(theme['.cm-org-collapsed-source-header']?.lineHeight).toBe('0');
    expect(theme['.cm-org-information-keyword']?.marginLeft).toBe('-0.4rem');
    expect(
      theme['.cm-org-inline-information-preamble-collapsed']?.position,
    ).toBe('relative');
    expect(
      theme['.cm-org-inline-information-preamble-collapsed']?.paddingTop,
    ).toBe('0.75rem');
    expect(theme['.cm-org-inline-information-preamble-handle']?.top).toBe(
      '0.75rem',
    );
    expect(
      theme[
        '.cm-org-inline-information-preamble-handle [data-source-range-summary]'
      ]?.backgroundColor,
    ).toBe('var(--app-bg-content)');
    expect(
      theme[
        '.cm-org-inline-information-preamble-handle [data-source-range-summary]'
      ]?.boxShadow,
    ).toBe('0 0 0 0.5rem var(--app-bg-content)');
    expect(
      theme[
        '.cm-org-inline-information-preamble-collapsed [data-source-range-header]'
      ]?.transform,
    ).toBe('translate(-50%, -50%)');
    expect(
      theme[
        '.cm-org-inline-information-preamble-collapsed [data-source-range-header]'
      ]?.top,
    ).toBe('0.75rem');
    expect(
      theme[
        '.cm-org-source-region.cm-org-inline-source-preamble.cm-org-inline-source-first::before'
      ]?.top,
    ).toBe('0.75rem');
  });
});

describe('inline source disclosure state', () => {
  it('keeps its identity when a transaction only moves the caret', () => {
    /*
     * Block decorations compare this field by identity. Rebuilding its Map on
     * every selection transaction made ordinary arrow-key motion look like an
     * expanded drawer and forced the complete block projection to be rebuilt
     * on a large note.
     */
    const state = EditorState.create({
      doc: ['* Heading', ':PROPERTIES:', ':ID: one', ':END:', 'Body'].join('\n'),
      extensions: [inlineSourceExpansion],
    });
    const before = state.field(inlineSourceExpansion);
    const after = state.update({ selection: { anchor: state.doc.line(5).from } }).state;

    expect(after.field(inlineSourceExpansion)).toBe(before);
  });
});

describe('block decorations', () => {
  it('builds a large note whose last block is unclosed', () => {
    /*
     * The source of an unclosed block and a metadata locator can overlap at the
     * end of a file. Their addressable positions are not emitted in document
     * order, so block decorations must be sorted before RangeSetBuilder sees
     * them. At this size the failure was an empty editor, not a partial draw.
     */
    const section = [
      '* Section',
      ':PROPERTIES:',
      ':DESCRIPTION: generated',
      ':END:',
      '#+cindex: generated',
      '',
      'A paragraph with *emphasis* and [[https://example.com][a link]].',
      '',
      '#+begin_quote',
      'A quotation.',
      '#+end_quote',
      '',
    ].join('\n');
    const doc = `${Array.from({ length: 5000 }, (_, index) =>
      section.replace('* Section', `* Section ${String(index)}`),
    ).join('\n')}\n#+begin_example\n:DRAWERNAME:`;

    expect(doc.length).toBeGreaterThan(800_000);
    expect(() => stateWith(doc)).not.toThrow();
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
