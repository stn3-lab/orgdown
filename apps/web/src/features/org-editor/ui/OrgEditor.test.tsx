import { act, createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Decoration, EditorView } from '@codemirror/view';
import { EditorSelection } from '@codemirror/state';
import { CommandProvider, useCommandHost, type CommandHost } from '@/features/commands';
import EditorCommands from './EditorCommands';
import { ORG_TOKEN_CLASSES } from '@/shared/components/org-token-classes';
import { CHECKBOX_BOX_CLASS, CHECKBOX_TARGET_CLASS } from '@/shared/components/checkbox-geometry';
import InlineDocumentSource from '@/features/document-metadata/components/InlineDocumentSource';
import { focusedEditor, rememberFocusedEditor } from '../model/focused-editor';
import type { EditorMode } from '@/shared/lib/settings/editor-mode';
import OrgEditor, { type OrgEditorHandle } from './OrgEditor';

const renderEditor = (value: string, mode: EditorMode = 'live') => {
  const calls = { onChange: vi.fn(), onSave: vi.fn(), onCancel: vi.fn() };
  const view = render(
    <OrgEditor
      value={value}
      onChange={calls.onChange}
      onSave={calls.onSave}
      onCancel={calls.onCancel}
      mode={mode}
      ariaLabel="编辑条目"
    />,
  );
  return { ...calls, rerender: view.rerender };
};

/** First utility class of a token kind, as a CSS selector. */
const selectorFor = (kind: keyof typeof ORG_TOKEN_CLASSES): string => {
  const token = ORG_TOKEN_CLASSES[kind].split(' ')[0] ?? '';
  return `[class~="${token.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"]`;
};

/** The text the editor is actually holding. */
const documentTextOf = (editor: HTMLElement): string =>
  EditorView.findFromDOM(editor)?.state.doc.toString() ?? '';

/** Focuses an editor and lets CodeMirror publish its focus-change effect. */
const focusEditor = async (editor: HTMLElement): Promise<EditorView> => {
  const view = EditorView.findFromDOM(editor);
  if (view === null) {
    throw new Error('The editor did not mount.');
  }
  await act(async () => {
    view.focus();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return view;
};

/** Reads the one projection CodeMirror currently has in the document. */
const visibleText = (node: Node): string => node.textContent ?? '';

/** Finds the one element the current projection draws for a selector. */
const visibleElement = (root: ParentNode, selector: string): Element | null =>
  root.querySelector(selector);

/** Reads the source from the latest change callback. */
const changedSource = (onChange: ReturnType<typeof vi.fn>): string | undefined =>
  onChange.mock.lastCall?.[0] as string | undefined;

describe('OrgEditor', () => {
  it('draws the margin a document is arranged in, unless the caller says otherwise', async () => {
    const { unmount } = render(
      <OrgEditor
        value={'* 一节\n  正文'}
        onChange={() => undefined}
        onSave={() => undefined}
        onCancel={() => undefined}
        ariaLabel="编辑条目"
      />,
    );
    const noteEditor = await screen.findByLabelText('编辑条目');
    // The gutters are siblings of the content, under the editor's own root.
    const noteRoot = noteEditor.closest('.cm-editor');

    // What a note's editor has always had: the fold chevrons and the handles.
    expect(noteRoot?.querySelector('.cm-foldGutter')).not.toBeNull();
    expect(noteRoot?.querySelector('.cm-org-blockGutter')).not.toBeNull();
    unmount();

    render(
      <OrgEditor
        value={'* 一节\n  正文'}
        onChange={() => undefined}
        onSave={() => undefined}
        onCancel={() => undefined}
        gutters={false}
        ariaLabel="编辑条目"
      />,
    );
    const entryEditor = await screen.findByLabelText('编辑条目');

    /*
     * A field in a stream instead: no column, so the writing starts where the
     * reading started (`ADR-0121`). Folding is the keyboard's business here,
     * which is why what is dropped is the gutter and not the fold service.
     */
    expect(entryEditor.closest('.cm-editor')?.querySelector('.cm-gutters')).toBeNull();
    expect(visibleText(entryEditor)).toContain('正文');
  });

  it('keeps the fold gutter visible when the workspace asks for it', async () => {
    const { rerender } = render(
      <OrgEditor
        value={'* 一节\n  正文'}
        onChange={() => undefined}
        onSave={() => undefined}
        onCancel={() => undefined}
        ariaLabel="编辑条目"
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');
    const root = editor.closest('.cm-editor');

    expect(root).toHaveAttribute('data-org-fold-gutter-always', 'false');

    rerender(
      <OrgEditor
        value={'* 一节\n  正文'}
        onChange={() => undefined}
        onSave={() => undefined}
        onCancel={() => undefined}
        alwaysShowFoldGutter
        ariaLabel="编辑条目"
      />,
    );

    await waitFor(() =>
      expect(root).toHaveAttribute('data-org-fold-gutter-always', 'true'),
    );
    expect(root?.querySelector('.cm-org-grip svg')).toHaveAttribute('width', '14');
  });

  it('hides the mounted gutter without rebuilding the editor', async () => {
    const props = {
      value: '* 一节\n  正文',
      onChange: () => undefined,
      onSave: () => undefined,
      onCancel: () => undefined,
      ariaLabel: '编辑条目',
    } as const;
    const { rerender } = render(<OrgEditor {...props} />);
    const editor = await screen.findByLabelText('编辑条目');
    const root = editor.closest('.cm-editor');
    const view = EditorView.findFromDOM(editor as HTMLElement);

    expect(root).toHaveAttribute('data-org-gutters', 'true');
    expect(root?.querySelector('.cm-gutters')).not.toBeNull();

    rerender(<OrgEditor {...props} showGutter={false} />);

    await waitFor(() => expect(root).toHaveAttribute('data-org-gutters', 'false'));
    expect(root?.querySelector('.cm-gutters')).not.toBeNull();
    expect(EditorView.findFromDOM(editor as HTMLElement)).toBe(view);

    rerender(<OrgEditor {...props} showGutter />);

    await waitFor(() => expect(root).toHaveAttribute('data-org-gutters', 'true'));
  });

  it('draws a drawer marker quietly', async () => {
    renderEditor(['* Heading', ':PROPERTIES:', ':ID: x', ':END:'].join('\n'));
    const editor = await screen.findByLabelText('编辑条目');

    // Org's punctuation, not the writing: one folded source line, like a block.
    await waitFor(() => {
      expect(
        editor.querySelector('[data-inline-document-source="drawer"]'),
      ).toHaveTextContent(':PROPERTIES:');
      expect(
        screen.getByRole('button', { name: '展开 :PROPERTIES:' }),
      ).toHaveAttribute('aria-expanded', 'false');
    });
  });

  it('does not add heading spacing when the source already has blank lines', async () => {
    renderEditor(['Before.', '', '* Heading', '', 'After.'].join('\n'));
    const editor = await screen.findByLabelText('编辑条目');

    await waitFor(() => {
      const heading = [...editor.querySelectorAll('.cm-line')].find((line) =>
        line.textContent?.includes('Heading'),
      );
      expect(heading).toHaveClass('cm-org-heading');
      expect(heading).not.toHaveClass('cm-org-heading-gap-before');
      expect(heading).not.toHaveClass('cm-org-heading-gap-after');
    });
  });

  it('keeps a bounded fallback when the source writes a heading tightly', async () => {
    renderEditor(['Before.', '* Heading', 'After.'].join('\n'));
    const editor = await screen.findByLabelText('编辑条目');

    await waitFor(() => {
      const heading = [...editor.querySelectorAll('.cm-line')].find((line) =>
        line.textContent?.includes('Heading'),
      );
      expect(heading).toHaveClass(
        'cm-org-heading',
        'cm-org-heading-gap-before',
        'cm-org-heading-gap-after',
      );
    });
  });

  it('keeps a heading title in place when its stars return', async () => {
    renderEditor(['** Child', 'Body'].join('\n'));
    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    expect(view).not.toBeNull();

    act(() => {
      view?.dispatch({ selection: { anchor: view.state.doc.length } });
    });
    await waitFor(() => {
      expect(editor.querySelector('[data-org-heading-prefix-face="blank"]')).toHaveAttribute(
        'data-org-heading-prefix',
        '2',
      );
      expect(editor.querySelector('[data-org-heading-prefix-face="blank"]')).toHaveAttribute(
        'data-org-heading-prefix-cells',
        '3',
      );
      const heading = [...editor.querySelectorAll('.cm-line')].find(
        (line) => line.textContent?.includes('Child'),
      );
      expect(heading).toHaveClass('cm-org-heading');
      expect(heading).not.toHaveClass('cm-org-section-level-2');
      const body = [...editor.querySelectorAll('.cm-line')].find(
        (line) => line.textContent === 'Body',
      );
      expect(body).toHaveClass('cm-org-section-level-2');
    });

    act(() => {
      view?.dispatch({ selection: { anchor: 1 } });
    });
    await waitFor(() => {
      const prefix = editor.querySelector('[data-org-heading-prefix-face="source"]');
      expect(prefix).toHaveClass('cm-org-heading-prefix', 'cm-org-heading-prefix-2');
      // `toHaveTextContent` normalises trailing whitespace. The source prefix
      // owns the required space after the stars, so assert the raw text node.
      expect(prefix?.textContent).toBe('** ');
      expect(prefix).toHaveAttribute('data-org-heading-prefix-cells', '3');
      expect((prefix as HTMLElement).style.getPropertyValue('--org-heading-prefix-cells')).toBe(
        '3',
      );
      expect(editor.querySelector('[data-org-heading-prefix-face="blank"]')).toBeNull();
    });
  });

  it('does not reveal a heading from a stale selection while the editor is inactive', async () => {
    render(
      <OrgEditor
        value={'** Child\nBody'}
        focusOnMount={false}
        onChange={() => undefined}
        onSave={() => undefined}
        onCancel={() => undefined}
        ariaLabel="编辑条目"
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The editor did not mount.');
    }

    act(() => {
      view.dispatch({ selection: { anchor: 1 } });
    });
    await waitFor(() => {
      expect(editor.querySelector('[data-org-heading-prefix-face="blank"]')).not.toBeNull();
      expect(editor.querySelector('[data-org-heading-prefix-face="source"]')).toBeNull();
    });

    act(() => {
      view.focus();
    });
    await waitFor(() => {
      expect(
        editor.querySelector('[data-org-heading-prefix-face="source"]')?.textContent,
      ).toBe('** ');
    });
  });

  it('keeps a property drawer attached to its heading', async () => {
    renderEditor(
      ['* Heading', ':PROPERTIES:', ':ID: x', ':END:', 'Body'].join('\n'),
    );
    const editor = await screen.findByLabelText('编辑条目');

    await waitFor(() => {
      const heading = [...editor.querySelectorAll('.cm-line')].find((line) =>
        line.textContent?.includes('Heading'),
      );
      expect(heading).toHaveClass('cm-org-heading');
      expect(heading).not.toHaveClass('cm-org-heading-gap-after');
    });
  });

  it('keeps a property drawer on its section axis', async () => {
    renderEditor(
      ['* Root', '** Child', '  :PROPERTIES:', '  :ID: x', '  :END:', 'Body'].join('\n'),
    );
    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    expect(view).not.toBeNull();
    act(() => {
      view?.dispatch({ selection: { anchor: view.state.doc.length } });
    });

    await waitFor(() => {
      const drawer = editor.querySelector('[data-inline-document-source="drawer"]');
      expect(drawer?.closest('.cm-line')).toHaveClass('cm-org-section-level-2');
    });

    await userEvent.click(
      screen.getByRole('button', { name: '展开 :PROPERTIES:' }),
    );
    await waitFor(() => {
      const opener = [...editor.querySelectorAll('.cm-line')].find((line) =>
        line.textContent?.includes(':PROPERTIES:'),
      );
      expect(opener).toHaveClass('cm-org-section-level-2');
    });
  });

  it('gives a folded property drawer its own source line', async () => {
    render(
      <OrgEditor
        value={['* Heading', ':PROPERTIES:', ':ID: x', ':END:', 'Body'].join('\n')}
        onChange={() => undefined}
        onSave={() => undefined}
        onCancel={() => undefined}
        renderDocumentInformation={(information) => (
          <span
            data-information-shape={information.shape}
            data-information-inline={String(information.inline)}
          >
            {information.source.split('\n')[0]}
          </span>
        )}
        ariaLabel="编辑条目"
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    expect(view).not.toBeNull();
    act(() => {
      view?.dispatch({ selection: { anchor: view.state.doc.length } });
    });

    await waitFor(() => {
      const heading = [...editor.querySelectorAll('.cm-line')].find((line) =>
        line.textContent?.includes('Heading'),
      );
      expect(heading).toHaveClass('cm-org-heading');
      expect(visibleText(heading as HTMLElement)).not.toContain(':PROPERTIES:');
      const drawer = editor.querySelector('[data-information-shape="drawer"]');
      expect(drawer).toHaveTextContent(':PROPERTIES:');
      expect(drawer).toHaveAttribute('data-information-inline', 'false');
    });
  });

  it('draws a file directive as metadata rather than document prose', async () => {
    renderEditor(['* 要回答的问题', '#+TODO: TODO DOING WAIT | DONE', '正文'].join('\n'));
    const editor = await screen.findByLabelText('编辑条目');

    await waitFor(() => {
      const directive = [...editor.querySelectorAll('.cm-line')].find((line) =>
        line.textContent?.includes('#+TODO:'),
      );
      expect(directive?.classList.contains('cm-org-directive')).toBe(true);
    });
  });

  it('marks footnote and note-link citations with point anchors', async () => {
    renderEditor('A claim[fn:source] links to [[reading][the reading]].');
    const editor = await screen.findByLabelText('编辑条目');

    await waitFor(() => {
      expect(editor.querySelectorAll('.cm-org-reference-point')).toHaveLength(2);
    });
  });

  it('keeps live preview on a line that carries a footnote point', async () => {
    renderEditor('A *bold* claim[fn:source] links to [[reading][the reading]].');
    const editor = await screen.findByLabelText('编辑条目');

    await waitFor(() => {
      expect(visibleText(editor)).toBe('A bold claim[fn:source] links to the reading.');
      expect(editor.querySelector(selectorFor('emphasis-bold'))).not.toBeNull();
      expect(editor.querySelector(selectorFor('link'))?.textContent).toBe('the reading');
      expect(
        editor.querySelector('[data-evidence-key^="evidence:footnote:0:"]'),
      ).not.toBeNull();
      expect(
        editor.querySelector('[data-evidence-key^="evidence:link:0:"]'),
      ).not.toBeNull();
    });
    expect(visibleText(editor)).not.toContain('*bold*');
    expect(visibleText(editor)).not.toContain('[[reading][the reading]]');
  });

  it('keeps a heading drawn when inline information follows it', async () => {
    render(
      <OrgEditor
        value={['* Heading', '#+CUSTOM: value', 'Body'].join('\n')}
        onChange={() => undefined}
        onSave={() => undefined}
        onCancel={() => undefined}
        renderDocumentInformation={(information) => (
          <span data-information-shape={information.shape}>{information.source}</span>
        )}
        ariaLabel="编辑条目"
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    expect(view).not.toBeNull();
    act(() => {
      view?.dispatch({ selection: { anchor: view.state.doc.length } });
    });

    await waitFor(() => {
      const heading = [...editor.querySelectorAll('.cm-line')].find((line) =>
        line.textContent?.includes('Heading'),
      );
      expect(heading).toHaveClass('cm-org-heading', 'cm-org-heading-1');
      expect(heading === null || heading === undefined ? '' : visibleText(heading)).toBe(
        'Heading',
      );
      expect(editor.querySelector('.cm-org-information-keyword')).not.toBeNull();
    });
    expect(visibleText(editor)).not.toContain('* Heading');
    expect(visibleText(editor)).toContain('#+CUSTOM: value');
  });

  it('passes the complete file preamble to the inline information renderer', async () => {
    render(
      <OrgEditor
        value={['#+AUTHOR: San', '#+LANGUAGE: en', '', 'Body'].join('\n')}
        onChange={() => undefined}
        onSave={() => undefined}
        onCancel={() => undefined}
        renderDocumentInformation={(information) => (
          <span
            data-information-shape={information.shape}
            data-information-source={information.source}
          >
            {information.label}
          </span>
        )}
        ariaLabel="编辑条目"
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    expect(view).not.toBeNull();
    act(() => {
      view?.dispatch({ selection: { anchor: view.state.doc.length } });
    });

    await waitFor(() => {
      const information = editor.querySelector('[data-information-shape="preamble"]');
      expect(information).not.toBeNull();
      expect(information).toHaveAttribute(
        'data-information-source',
        '#+AUTHOR: San\n#+LANGUAGE: en',
      );
    });
    expect(visibleText(editor)).toContain('Body');
  });

  it('does not draw begin/end markers around an expanded file preamble', async () => {
    const user = userEvent.setup();
    render(
      <OrgEditor
        value={['#+TITLE: Reading', '#+AUTHOR: San', '', 'Body'].join('\n')}
        onChange={() => undefined}
        onSave={() => undefined}
        onCancel={() => undefined}
        renderDocumentInformation={(information) => (
          <InlineDocumentSource {...information} />
        )}
        ariaLabel="编辑条目"
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');
    await focusEditor(editor);

    await user.click(await screen.findByRole('button', { name: /^展开文档信息/ }));

    await waitFor(() => {
      expect(editor.querySelector('.cm-org-inline-source-preamble')).not.toBeNull();
      expect(
        editor.querySelector('.cm-org-inline-information-preamble-handle'),
      ).not.toBeNull();
      expect(
        editor.querySelector('.cm-org-source-region.cm-org-inline-source-preamble'),
      ).not.toBeNull();
      expect(visibleText(editor)).toContain('#+TITLE: Reading');
      expect(editor.querySelector('.cm-org-source-region-marker')).toBeNull();
      expect(editor.querySelector('.cm-org-source-region-end-marker')).toBeNull();
    });
  });

  it('keeps a component keyword as an inline bubble instead of a point on the picture', async () => {
    render(
      <OrgEditor
        value={[
          '* Figures',
          '#+DOWNLOAD: screenshot',
          '[[file:images/shot.png]]',
        ].join('\n')}
        onChange={() => undefined}
        onSave={() => undefined}
        onCancel={() => undefined}
        renderDocumentInformation={(information) => (
          <span data-information-shape={information.shape}>{information.source}</span>
        )}
        renderAttachment={() => <span>截图</span>}
        ariaLabel="编辑条目"
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');

    await waitFor(() => {
      expect(visibleText(editor)).toContain('截图');
      expect(visibleText(editor)).toContain('#+DOWNLOAD: screenshot');
      expect(editor.querySelector('.cm-org-information-keyword')).not.toBeNull();
    });
  });

  it('shows a delimited block as its complete source and lets it start expanded', async () => {
    render(
      <OrgEditor
        value={[
          '* Root',
          '** Code',
          '#+BEGIN_SRC python :results output',
          'print(1)',
          '#+END_SRC',
        ].join('\n')}
        onChange={() => undefined}
        onSave={() => undefined}
        onCancel={() => undefined}
        ariaLabel="编辑条目"
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');

    await waitFor(() => {
      expect(visibleText(editor)).toContain('#+BEGIN_SRC python :results output');
      expect(visibleText(editor)).toContain('#+END_SRC');
      const sourceLines = [...editor.querySelectorAll('.cm-org-source-region')];
      expect(sourceLines).toHaveLength(3);
      for (const line of sourceLines) {
        // The dashed frame follows the section axis on every source row.
        expect(line).toHaveClass('cm-org-section-level-2');
      }
      expect(editor.querySelectorAll('.cm-org-source-region-marker')).toHaveLength(1);
      expect(editor.querySelectorAll('.cm-org-source-region-end-marker')).toHaveLength(1);
      expect(editor.querySelector('.cm-org-inline-source-block')).not.toBeNull();
      expect(editor.querySelector('[data-source-range-toggle]')).toBeInTheDocument();
      expect(
        editor.querySelector('.cm-org-inline-source-first [data-source-range-toggle]'),
      ).not.toBeNull();
    });
  });

  it('hides an emphasis the caret is not in, and brings its markers back', async () => {
    renderEditor('say *bold* here');
    const editor = await screen.findByLabelText('编辑条目');

    /*
     * Live preview draws the writing and leaves the punctuation out — but this
     * is still the editor, so the characters are one caret move away. The rule
     * is Obsidian's: the source of an element comes back while the caret is
     * inside that element (`docs/design/obsidian-alignment.md`).
     */
    await waitFor(() => {
      expect(editor.querySelector(selectorFor('emphasis-bold'))).not.toBeNull();
    });
    expect(visibleText(editor)).toBe('say bold here');

    const view = EditorView.findFromDOM(editor as HTMLElement);
    expect(view).not.toBeNull();
    act(() => {
      view?.dispatch({ selection: { anchor: 6 } });
    });

    await waitFor(() => expect(visibleText(editor)).toBe('say *bold* here'));
    expect(editor.querySelector(selectorFor('emphasis-marker'))).not.toBeNull();
  });

  it('switches an inline link from one projection to the source it replaces', async () => {
    const value = 'read [[https://example.com][docs]] today';
    renderEditor(value);

    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement)!;
    expect(visibleText(editor)).toBe('read docs today');
    expect(editor.querySelector('.inline-flex.items-center.gap-1')).not.toBeNull();
    expect(editor.querySelector('[data-org-source-from]')).toBeNull();

    act(() => {
      view.dispatch({ selection: { anchor: value.indexOf('docs') + 2 } });
    });

    await waitFor(() => expect(visibleText(editor)).toBe(value));
    expect(editor.querySelector('.inline-flex.items-center.gap-1')).toBeNull();
  });

  it('replaces a drawn table with its source only while the caret is inside it', async () => {
    const value = '| 名字 | 数 |\n|------+---:|\n| 甲 | 1 |\n\n下面一行';
    renderEditor(value);

    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement)!;
    act(() => {
      view.dispatch({ selection: { anchor: value.length } });
    });

    await waitFor(() => expect(editor.querySelector('table')).not.toBeNull());
    const drawn = editor.querySelector('.cm-org-table');
    const sourceLine = [...editor.querySelectorAll('.cm-line')].find(
      (line) => line.textContent?.includes('| 名字 | 数 |'),
    );
    expect(drawn).not.toBeNull();
    expect(sourceLine).toBeUndefined();

    act(() => {
      view.dispatch({ selection: { anchor: 3 } });
    });

    await waitFor(() => expect(editor.querySelector('table')).toBeNull());
    expect(
      [...editor.querySelectorAll('.cm-line')].some((line) =>
        line.textContent?.includes('| 名字 | 数 |'),
      ),
    ).toBe(true);
  });

  it('reports where the caret is, and what surrounds it', async () => {
    const onCaretContext = vi.fn();
    render(
      <OrgEditor
        value="placeholder"
        onChange={vi.fn()}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        onCaretContext={onCaretContext}
        ariaLabel="编辑条目"
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');

    await userEvent.setup().click(editor);
    await userEvent.setup().keyboard('{Control>}a{/Control}');
    await userEvent.setup().paste('see [[Read');

    /*
     * The editor reports rather than decides: what a `[[` means is a question
     * about links, and that belongs to whoever put a picker on the page.
     */
    await waitFor(() => {
      expect(onCaretContext).toHaveBeenCalledWith(
        expect.objectContaining({
          lineText: 'see [[Read',
          lineFrom: 0,
          caret: 10,
        }),
      );
    });
  });

  it('does not measure layout while the caret moves through ordinary prose', async () => {
    const onCaretContext = vi.fn();
    const coordsAtPos = vi.spyOn(EditorView.prototype, 'coordsAtPos');
    render(
      <OrgEditor
        value={'first line\nsecond line'}
        onChange={vi.fn()}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        onCaretContext={onCaretContext}
        ariaLabel="编辑条目"
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The editor did not mount.');
    }
    coordsAtPos.mockClear();

    act(() => {
      view.dispatch({ selection: { anchor: view.state.doc.line(2).to } });
    });

    await waitFor(() => {
      expect(onCaretContext).toHaveBeenCalledWith(
        expect.objectContaining({
          lineText: 'second line',
          caret: view.state.doc.length,
          bottom: null,
          left: null,
        }),
      );
    });
    expect(coordsAtPos).not.toHaveBeenCalled();
    coordsAtPos.mockRestore();
  });

  it('leaves pointer placement to CodeMirror instead of consulting the DOM caret', async () => {
    renderEditor('alpha beta');
    const editor = await screen.findByLabelText('编辑条目');
    const caretPositionFromPoint = vi.fn();
    Object.defineProperty(document, 'caretPositionFromPoint', {
      configurable: true,
      value: caretPositionFromPoint,
    });
    try {
      editor.dispatchEvent(
        new MouseEvent('mousedown', {
          bubbles: true,
          button: 0,
          clientX: 120,
          clientY: 80,
        }),
      );
      expect(caretPositionFromPoint).not.toHaveBeenCalled();
    } finally {
      Reflect.deleteProperty(document, 'caretPositionFromPoint');
    }
  });

  it('writes a range when the caller asks it to', async () => {
    const onChange = vi.fn();
    const ref = createRef<OrgEditorHandle>();
    render(
      <OrgEditor
        ref={ref}
        value="see [[Read"
        onChange={onChange}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        ariaLabel="编辑条目"
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');

    // A completion is a single edit: the caret moves past it and the change is
    // one step in the editor's own undo history.
    ref.current?.replaceRange(4, 10, '[[orgdown://note/reading][Reading notes]]');

    await waitFor(() => {
      expect(changedSource(onChange)).toBe('see [[orgdown://note/reading][Reading notes]]');
    });
    /*
     * The document is the truth, and the caret is left inside the link — so the
     * screen is showing the source for the same reason the editor always does
     * when the caret is in an element (`ADR-0044`).
     */
    expect(documentTextOf(editor)).toBe('see [[orgdown://note/reading][Reading notes]]');
  });

  it('gives a menu the keys it asks for, and leaves the rest alone', async () => {
    const onMenuKey = vi.fn(() => true);
    const onChange = vi.fn();
    render(
      <OrgEditor
        value="placeholder"
        onChange={onChange}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        onMenuKey={onMenuKey}
        ariaLabel="编辑条目"
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');
    await typeIntoEditor(editor, '- [ ] buy milk');
    onChange.mockClear();

    fireEvent.keyDown(editor, { key: 'Enter' });

    // While a picker is open, Enter chooses a row instead of continuing the
    // list — and only then: the callback said it handled this key.
    expect(onMenuKey).toHaveBeenCalledWith('Enter');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('renders the document with its syntax marked', async () => {
    renderEditor('- [ ] buy milk #shopping');

    const editor = await screen.findByLabelText('编辑条目');

    await waitFor(() => {
      expect(editor.querySelector(selectorFor('tag'))).not.toBeNull();
    });
    /*
     * The caret is on this line but not on the box itself, so the box stays
     * drawn: the element is the marker, not the line (`ADR-0289`), and a line
     * somebody is writing keeps the shape it reads with.
     */
    expect(visibleElement(editor, 'input[type="checkbox"]')).not.toBeNull();

    // A caret inside the marker is what brings `[ ]` back.
    const boxView = EditorView.findFromDOM(editor as HTMLElement);
    act(() => {
      boxView?.dispatch({ selection: { anchor: 3 } });
    });
    await waitFor(() =>
      expect(visibleElement(editor, 'input[type="checkbox"]')).toBeNull(),
    );
    expect(visibleText(editor)).toContain('[ ]');
  });

  it('marks a reference to a named block while it is being typed', async () => {
    // The spelling stays visible — WYTIWYG — but the reference is easy to scan,
    // which is what makes `((name))` usable (`ADR-0018`).
    renderEditor('见 ((间隔的那句话))。');

    const editor = await screen.findByLabelText('编辑条目');

    await waitFor(() => {
      expect(editor.querySelector(selectorFor('block-reference'))).not.toBeNull();
    });
    expect(visibleText(editor)).toContain('((间隔的那句话))');
  });

  it('shows every character in source mode', async () => {
    const value = '* TODO [#A] read [[https://example.com][docs]] :work:';
    renderEditor(value, 'source');

    const editor = await screen.findByLabelText('编辑条目');

    // Source mode is the file in front of the user: markup stays visible and is
    // only made easier to scan.
    await waitFor(() => {
      expect(editor.querySelector(selectorFor('heading'))).not.toBeNull();
    });
    expect(visibleText(editor)).toBe(value);
  });

  it('draws a link as its label without rewriting it', async () => {
    const value = 'read [[https://example.com][docs]] today';
    renderEditor(value);

    const editor = await screen.findByLabelText('编辑条目');

    /*
     * The screen says what the link reads as; the document still says what the
     * user wrote (`ADR-0002`). A view that rewrote the text would be an editor
     * that edits while it renders.
     */
    await waitFor(() => expect(visibleText(editor)).toBe('read docs today'));
    const view = EditorView.findFromDOM(editor as HTMLElement);
    expect(view?.state.doc.toString()).toBe(value);
  });

  it('reveals only the element the caret is in', async () => {
    const value = 'a *bold* b\nc [[https://example.com][docs]] d';
    renderEditor(value);

    const editor = await screen.findByLabelText('编辑条目');
    /*
     * Read the visible text of each line: CodeMirror draws one line per
     * element, and the projection keeps the hidden face mounted beside it.
     * The second line is what caught a real bug: spans are measured from the
     * start of their line and the caret is measured from the start of the
     * document, and comparing the two spaces directly revealed every element
     * on every line after the first.
     */
    const lines = () =>
      [...editor.querySelectorAll('.cm-line')].map(visibleText);
    await waitFor(() => expect(lines()).toEqual(['a bold b', 'c docs d']));

    const view = EditorView.findFromDOM(editor as HTMLElement);
    // The caret goes inside the emphasis on the first line; the link on the
    // second line is not the element being edited, so it stays drawn.
    act(() => {
      view?.dispatch({ selection: { anchor: 4 } });
    });

    await waitFor(() => expect(lines()).toEqual(['a *bold* b', 'c docs d']));
  });

  it('shows the caret line as source and keeps every other line drawn', async () => {
    const value = 'a *bold* b\nc [[https://example.com][docs]] d';
    renderEditor(value, 'line');

    const editor = await screen.findByLabelText('编辑条目');
    const lines = () => [...editor.querySelectorAll('.cm-line')].map(visibleText);
    await focusEditor(editor);

    /*
     * The caret starts at offset zero, so the first line is the one being
     * edited. Unlike live preview, the whole line is source: line preview is
     * the Typora-shaped mode `ADR-0295`, not a different reveal boundary for
     * each inline element.
     */
    await waitFor(() => expect(lines()).toEqual(['a *bold* b', 'c docs d']));

    const view = EditorView.findFromDOM(editor as HTMLElement);
    act(() => {
      view?.dispatch({ selection: { anchor: value.indexOf('c ') + 2 } });
    });

    // The reveal moves with the caret, and only that line changes.
    await waitFor(() =>
      expect(lines()).toEqual(['a bold b', 'c [[https://example.com][docs]] d']),
    );
    expect(view?.state.doc.toString()).toBe(value);
  });

  it('draws a multi-line block while the caret is outside it in line mode', async () => {
    const value = '| 名字 | 数 |\n|------+---:|\n| 甲 | 1 |\n\n下面一行';
    renderEditor(value, 'line');

    const editor = await screen.findByLabelText('编辑条目');
    const view = await focusEditor(editor);

    expect(visibleElement(editor, 'table')).toBeNull();
    act(() => {
      view?.dispatch({ selection: { anchor: value.length } });
    });

    // A line is the reveal unit for prose, but a block remains one thing:
    // showing only one row of a table as source would be neither reading nor
    // editing (`ADR-0047`, `ADR-0295`).
    await waitFor(() => expect(visibleElement(editor, 'table')).not.toBeNull());
    expect(view?.state.doc.toString()).toBe(value);
  });

  it('shows the whole table as source while the caret is anywhere inside it', async () => {
    const value = '| 名字 | 数 |\n|------+---:|\n| *甲* | 1 |\n\n下面一行';
    renderEditor(value, 'line');

    const editor = await screen.findByLabelText('编辑条目');

    /*
     * Line preview treats a multi-line block as one element (`ADR-0047`), so an
     * emphasis in the last row cannot stay drawn while the caret is editing the
     * first row. Half a table as source would make the structure harder to read
     * at exactly the moment somebody is changing it.
     */
    await waitFor(() => expect(visibleText(editor)).toContain('| *甲* | 1 |'));
    expect(visibleElement(editor, 'table')).toBeNull();
  });

  it('ticks a task through the checkbox it draws', async () => {
    const onChange = vi.fn();
    render(
      <OrgEditor
        value={'今天\n- [ ] buy milk'}
        onChange={onChange}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        ariaLabel="编辑条目"
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');

    const box = await waitFor(() => {
      const found = visibleElement(editor, 'input[type="checkbox"]');
      expect(found).not.toBeNull();
      return found as HTMLInputElement;
    });
    expect(box.checked).toBe(false);
    /*
     * The box is drawn from the same geometry as the reading surface's
     * (`checkbox-geometry.ts`): opened for writing, the line must not move
     * (`ADR-0289`).
     */
    expect(box.className).toBe(CHECKBOX_BOX_CLASS);
    expect(box.parentElement?.className).toBe(CHECKBOX_TARGET_CLASS);

    fireEvent.click(box);

    /*
     * The tick is a change to the file, not to the view: it goes through the
     * same helper the reading surface uses, so `[ ]` becomes `[X]` and nothing
     * else on the line moves (`ADR-0044`).
     */
    await waitFor(() => expect(documentTextOf(editor)).toBe('今天\n- [X] buy milk'));
  });

  it('claims the keyboard only when it asked for it', async () => {
    /*
     * A stream scrolls past an entry and mounts its editor; that is not the
     * writer arriving, so the window's commands must still act on the document
     * being written, not on whichever entry happened to mount last
     * (`ADR-0062`, `ADR-0289`).
     */
    rememberFocusedEditor(null);
    const quiet = render(
      <OrgEditor
        value="一段话"
        focusOnMount={false}
        onChange={() => undefined}
        onSave={() => undefined}
        onCancel={() => undefined}
        ariaLabel="编辑条目"
      />,
    );
    await screen.findByLabelText('编辑条目');
    expect(focusedEditor()).toBeNull();
    quiet.unmount();

    render(
      <OrgEditor
        value="一段话"
        onChange={() => undefined}
        onSave={() => undefined}
        onCancel={() => undefined}
        ariaLabel="编辑条目"
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor);
    expect(view).not.toBeNull();
    await waitFor(() => expect(focusedEditor()).toBe(view));
  });

  it('stops taking writing without being swapped for another component', async () => {
    const props = {
      value: '正文',
      onChange: () => undefined,
      onSave: () => undefined,
      onCancel: () => undefined,
      ariaLabel: '编辑条目',
    };
    const { rerender } = render(<OrgEditor {...props} editable={false} />);
    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor);

    // Selection mode turns the writing off and keeps the surface — and with it
    // the reader's place — as it was.
    expect(editor).toHaveAttribute('contenteditable', 'false');

    rerender(<OrgEditor {...props} editable />);
    await waitFor(() => expect(editor).toHaveAttribute('contenteditable', 'true'));
    expect(EditorView.findFromDOM(editor)).toBe(view);
  });

  it('waits to adopt a replacement until the writer leaves, unless the caller says it is theirs', async () => {
    const props = {
      onChange: () => undefined,
      onSave: () => undefined,
      onCancel: () => undefined,
      ariaLabel: '编辑条目',
    };
    const { rerender } = render(<OrgEditor {...props} value="一" />);
    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor);
    expect(view).not.toBeNull();
    /*
     * A page with no layout reports no focus, and the question here is about
     * the rule, not the browser: say the writer is at the keyboard.
     */
    Object.defineProperty(view, 'hasFocus', { configurable: true, get: () => true });

    // The writer has typed something the parent has not written back yet.
    act(() => {
      view?.dispatch({ changes: { from: 1, insert: 'x' } });
    });
    rerender(<OrgEditor {...props} value="家长版本" />);
    await waitFor(() => expect(documentTextOf(editor)).toBe('一x'));

    // An undo from the workspace's history is a replacement meant for now.
    rerender(<OrgEditor {...props} value="二" externalRevision={1} />);
    await waitFor(() => expect(documentTextOf(editor)).toBe('二'));

    act(() => {
      view?.dispatch({ changes: { from: 1, insert: 'y' } });
    });
    rerender(<OrgEditor {...props} value="三" />);
    await waitFor(() => expect(documentTextOf(editor)).toBe('二y'));

    // Leaving the field is when a replacement that waited can land.
    fireEvent.blur(editor);
    await waitFor(() => expect(documentTextOf(editor)).toBe('三'));
  });

  it('brings a line into view, marks it, and refuses lines the document does not have', async () => {
    const handle = createRef<OrgEditorHandle>();
    render(
      <OrgEditor
        ref={handle}
        value={'* 一节\n  正文\n  再一行'}
        onChange={() => undefined}
        onSave={() => undefined}
        onCancel={() => undefined}
        ariaLabel="编辑条目"
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');

    act(() => handle.current?.revealLine(1, { highlight: true }));
    await waitFor(() =>
      expect(editor.querySelector('[data-highlighted="true"]')).toHaveTextContent('正文'),
    );

    // Going somewhere else is leaving the mark behind.
    act(() => handle.current?.revealLine(2));
    await waitFor(() => expect(editor.querySelector('[data-highlighted="true"]')).toBeNull());

    // A line the document does not have is not a place to go, and has no top.
    act(() => handle.current?.revealLine(9, { highlight: true, focus: true }));
    expect(editor.querySelector('[data-highlighted="true"]')).toBeNull();
    expect(handle.current?.lineTop(0)).toEqual(expect.any(Number));
    expect(handle.current?.lineTop(-1)).toBeNull();
    expect(handle.current?.lineTop(3)).toBeNull();
  });

  it('draws an attachment with the host’s own renderer', async () => {
    render(
      <OrgEditor
        value={'看这个：\n[[file:journal/attachments/a.png][截图]]'}
        onChange={vi.fn()}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        renderAttachment={(path, label) => (
          <img data-testid="media" alt={label ?? path} src={`blob:${path}`} />
        )}
        ariaLabel="编辑条目"
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');

    /*
     * The widget is a bare DOM node CodeMirror owns; the component is rendered
     * into it by the editor, which is the only way it keeps the providers it
     * reads the workspace through (`widget-host.ts`).
     */
    expect(await screen.findByTestId('media')).toHaveAttribute(
      'src',
      'blob:journal/attachments/a.png',
    );
    expect(visibleText(editor)).not.toContain('file:');
  });

  it('lets controls inside an attachment receive their own click', async () => {
    const user = userEvent.setup();
    const onTranscribe = vi.fn();
    render(
      <OrgEditor
        value={'[[file:journal/attachments/recording.m4a][录音]]'}
        onChange={vi.fn()}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        renderAttachment={() => (
          <button type="button" onClick={onTranscribe}>
            转文字
          </button>
        )}
        ariaLabel="编辑条目"
      />,
    );

    await user.click(await screen.findByRole('button', { name: '转文字' }));

    /*
     * A media widget belongs to the text, but its controls do not: CodeMirror
     * must not reinterpret the pointer as a caret gesture before the button's
     * click handler runs.
     */
    expect(onTranscribe).toHaveBeenCalledTimes(1);
  });

  it('names an attachment when the host cannot draw it', async () => {
    // A host that draws nothing must not leave a hole: the name is what is left.
    renderEditor('看这个：\n[[file:journal/attachments/a.png][截图]]');

    const editor = await screen.findByLabelText('编辑条目');
    await waitFor(() => expect(visibleText(editor)).toContain('截图'));
  });

  it('draws a table while the caret is elsewhere, and its source while it is in it', async () => {
    const value = '| 名字 | 数 |\n|------+---:|\n| 甲 | 1 |\n\n下面一行';
    renderEditor(value);

    const editor = await screen.findByLabelText('编辑条目');
    const view = await focusEditor(editor);

    // The caret starts at the table's first line, so that line is the one being
    // edited and the table is still source.
    expect(visibleElement(editor, 'table')).toBeNull();

    act(() => {
      view?.dispatch({ selection: { anchor: value.length } });
    });
    await waitFor(() => expect(visibleElement(editor, 'table')).not.toBeNull());
    expect(screen.getByRole('columnheader', { name: '名字' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '甲' })).toBeInTheDocument();

    // Putting the caret back in the table brings the pipes back: a cell is
    // edited where it is written (`ADR-0047`).
    act(() => {
      view?.dispatch({ selection: { anchor: 3 } });
    });
    await waitFor(() => expect(visibleElement(editor, 'table')).toBeNull());
    expect(documentTextOf(editor)).toBe(value);
  });

  it('uses one source disclosure for a delimited block', async () => {
    const user = userEvent.setup();
    const value = '#+BEGIN_SRC python\nprint(1)\n#+END_SRC\n\n之后';
    renderEditor(value);

    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement)!;

    act(() => {
      view.dispatch({ selection: { anchor: value.length } });
    });

    /*
     * A delimited block starts expanded, with its close control attached to
     * the native opener rather than occupying the outline gutter.
     */
    await waitFor(() => {
      expect(editor.querySelector('[data-source-range-toggle]')).toBeInTheDocument();
      expect(editor.querySelector('.cm-org-source-region-marker')).toHaveTextContent(
        '#+BEGIN_SRC python',
      );
      expect(visibleText(editor)).toContain('#+BEGIN_SRC python');
      expect(visibleText(editor)).toContain('#+END_SRC');
    });

    await user.click(screen.getByRole('button', { name: '收起 #+BEGIN_SRC python' }));

    await waitFor(() => {
      expect(
        editor.querySelector('[data-inline-document-source="block"]'),
      ).toHaveAttribute('data-inline-document-expanded', 'false');
      const collapsedHeader = editor.querySelector('.cm-org-collapsed-source-header');
      expect(collapsedHeader).not.toBeNull();
      expect(collapsedHeader).toHaveClass('cm-org-collapsed-source-header');
      expect(collapsedHeader?.closest('.cm-line')).toHaveClass(
        'cm-org-collapsed-source-line',
        'cm-org-inline-source-block',
        'cm-org-inline-source-first',
      );
      expect(visibleText(editor)).toContain('#+BEGIN_SRC python');
      expect(visibleText(editor)).not.toContain('print(1)');
    });

    await user.click(screen.getByRole('button', { name: '展开 #+BEGIN_SRC python' }));

    await waitFor(() => {
      expect(editor.querySelector('[data-source-range-toggle]')).toBeInTheDocument();
      expect(visibleText(editor)).toContain('print(1)');
    });
    expect(documentTextOf(editor)).toBe(value);
  });

  it('folds a block from the left gutter, the same way as its opener arrow', async () => {
    const value = '#+BEGIN_SRC python\nprint(1)\n#+END_SRC\n\n之后';
    renderEditor(value);

    const editor = await screen.findByLabelText('编辑条目');
    const shell = EditorView.findFromDOM(editor as HTMLElement)!.dom;
    const marker = await waitFor(() => {
      const found = shell.querySelector(
        '.cm-org-fold[data-org-fold-kind="block"][aria-label="折叠 #+BEGIN_SRC python"]',
      );
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });

    fireEvent.click(marker);

    await waitFor(() => {
      expect(
        editor.querySelector('[data-inline-document-source="block"]'),
      ).toHaveAttribute('data-inline-document-expanded', 'false');
      expect(visibleText(editor)).not.toContain('print(1)');
    });

    const closedMarker = await waitFor(() => {
      const found = shell.querySelector(
        '.cm-org-fold[data-org-fold-kind="block"][aria-label="展开 #+BEGIN_SRC python"]',
      );
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    fireEvent.click(closedMarker);

    await waitFor(() => {
      expect(visibleText(editor)).toContain('print(1)');
    });
    expect(documentTextOf(editor)).toBe(value);
  });

  it('walks into a drawn table when the caret reaches its edge', async () => {
    // No blank line: the caret has to be on the line *next to* the table for
    // "keep going up" to mean "go into it".
    const value = '| 名字 | 数 |\n|------+---:|\n| 甲 | 1 |\n下面一行';
    renderEditor(value);

    const editor = await screen.findByLabelText('编辑条目');
    const view = await focusEditor(editor);
    // Start below the table, where it is drawn.
    act(() => {
      view.dispatch({ selection: { anchor: value.length } });
    });
    await waitFor(() => expect(visibleElement(editor, 'table')).not.toBeNull());

    /*
     * CodeMirror's own vertical motion steps over a block replacement, so
     * arrowing up from the line below would land above the table and leave it
     * drawn. Someone pressing Up means "go into it".
     */
    act(() => {
      view.dispatch({ selection: { anchor: value.length } });
    });
    fireEvent.keyDown(editor, { key: 'ArrowUp' });

    await waitFor(() => expect(visibleElement(editor, 'table')).toBeNull());
    expect(documentTextOf(editor)).toBe(value);
  });

  it('keeps the vertical goal column when the caret enters a drawn block', async () => {
    const value = '| 名字 | 数 |\n|------+---:|\n| 甲 | 1 |\n下面一行';
    renderEditor(value);

    const editor = await screen.findByLabelText('编辑条目');
    const view = await focusEditor(editor);
    act(() => {
      view.dispatch({
        selection: EditorSelection.create([
          EditorSelection.cursor(value.length, undefined, undefined, 6),
        ]),
      });
    });
    expect(view.state.selection.main.goalColumn).toBe(6);
    fireEvent.keyDown(editor, { key: 'ArrowUp' });

    await waitFor(() => expect(visibleElement(editor, 'table')).toBeNull());
    expect(view.state.selection.main.goalColumn).toBe(6);
  });

  it('walks into a drawn table across the blank lines around it', async () => {
    const value = ['上面一行', '', '| 名字 | 数 |', '|------+---:|', '| 甲 | 1 |', '', '下面一行'].join(
      '\n',
    );
    renderEditor(value);

    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement)!;

    // The blank line below the table is part of the widget's visual height.
    // Moving up from the line after it must still land inside the table.
    act(() => {
      view.dispatch({ selection: { anchor: value.length } });
    });
    await waitFor(() => expect(visibleElement(editor, 'table')).not.toBeNull());
    fireEvent.keyDown(editor, { key: 'ArrowUp' });
    await waitFor(() => expect(visibleElement(editor, 'table')).toBeNull());

    // The same rule holds when moving down from above. A blank line is a gap,
    // not content that may be skipped together with the block.
    act(() => {
      view.dispatch({ selection: { anchor: 0 } });
    });
    await waitFor(() => expect(visibleElement(editor, 'table')).not.toBeNull());
    fireEvent.keyDown(editor, { key: 'ArrowDown' });
    await waitFor(() => expect(visibleElement(editor, 'table')).toBeNull());
    expect(documentTextOf(editor)).toBe(value);
  });

  it('draws the lines that have to line up in the mono face', async () => {
    const value = '| 名字 | 数 |\n|------+---:|\n| 甲 | 1 |\n\n之后';
    renderEditor(value);

    const editor = await screen.findByLabelText('编辑条目');
    const shell = EditorView.findFromDOM(editor as HTMLElement)!.dom;
    const monoLines = () => [...shell.querySelectorAll('.cm-line.font-mono')];

    /*
     * The caret starts on the table's first line, so the table is source — which
     * is exactly when its columns are counted in characters, and therefore when
     * it is drawn in the face where a column is a column (`ADR-0055`).
     */
    await waitFor(() => expect(monoLines()).toHaveLength(3));
    expect(monoLines().map((line) => line.textContent)).toEqual([
      '| 名字 | 数 |',
      '|------+---:|',
      '| 甲 | 1 |',
    ]);

    // Away from it the table is a grid, and nothing on screen needs that face.
    act(() => {
      EditorView.findFromDOM(editor as HTMLElement)!.dispatch({
        selection: { anchor: value.length },
      });
    });
    await waitFor(() => expect(visibleElement(shell, 'table')).not.toBeNull());
    expect(monoLines()).toHaveLength(0);
  });

  it('keeps table columns lined up in source mode too', async () => {
    // Source mode shows every character, and a table's characters are columns.
    renderEditor('| 名字 | 数 |\n|------+---:|\n| 甲 | 1 |', 'source');

    const editor = await screen.findByLabelText('编辑条目');
    const shell = EditorView.findFromDOM(editor as HTMLElement)!.dom;

    await waitFor(() => expect(shell.querySelectorAll('.cm-line.font-mono')).toHaveLength(3));
  });

  it('folds and unfolds the whole document through the window’s commands', async () => {
    const value = ['* One', '  prose', '* Two', '  more', '* Three', '  last'].join('\n');
    const commands: CommandHost[] = [];
    const Harness = () => {
      commands.push(useCommandHost());
      return (
        <OrgEditor
          value={value}
          onChange={vi.fn()}
          onSave={vi.fn()}
          onCancel={vi.fn()}
          ariaLabel="编辑条目"
        />
      );
    };
    render(
      <CommandProvider>
        <Harness />
        <EditorCommands />
      </CommandProvider>,
    );

    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement)!;
    const lines = () => view.dom.querySelectorAll('.cm-line').length;

    /*
     * The palette commands act on the editor the user was last in (`ADR-0062`),
     * which is why the caret is moved first: that is what "last in" means.
     */
    act(() => {
      view.dispatch({ selection: { anchor: 2 } });
    });
    const before = lines();

    expect((await commands[0]!.run('editor.foldAll'))).toBe(true);
    await waitFor(() => expect(lines()).toBeLessThan(before));
    // Folding is a view of the file: nothing was edited.
    expect(view.state.doc.toString()).toBe(value);

    expect((await commands[0]!.run('editor.unfoldAll'))).toBe(true);
    await waitFor(() => expect(lines()).toBe(before));
    expect(view.state.doc.toString()).toBe(value);
  });

  it('folds a section from the chevron in the gutter, and says which state it is in', async () => {
    const value = '* 标题\n  正文\n* 另一个\n  另一段';
    renderEditor(value);

    const editor = await screen.findByLabelText('编辑条目');
    /*
     * The gutter is the editor's, not the text's: `aria-label` is on
     * `.cm-content`, and the fold chevrons live in a sibling element. Asking the
     * view for its own DOM is the honest way to reach both.
     */
    const shell = EditorView.findFromDOM(editor as HTMLElement)!.dom;
    const lines = () => shell.querySelectorAll('.cm-line').length;

    /*
     * The marker is the editor's own (`ADR-0054`): a chevron offered by the
     * gutter while the section can be folded, kept visible once it is folded.
     * The first element in the gutter is CodeMirror's sizing spacer, so the
     * marker that belongs to a line is the one carrying a label.
     */
    const marker = await waitFor(() => {
      const found = shell.querySelector('.cm-org-fold-open[aria-label="折叠"]');
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    const before = lines();

    fireEvent.click(marker);

    const chip = await waitFor(() => {
      const found = shell.querySelector('.cm-org-fold-chip');
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    expect(chip.getAttribute('aria-label')).toBe('已折叠');
    expect(chip.title).toBe('展开');
    expect(lines()).toBeLessThan(before);
    expect(shell.querySelector('.cm-org-fold-closed')?.getAttribute('aria-label')).toBe('展开');

    // Folding hides text; it never edits it.
    expect(documentTextOf(editor)).toBe(value);

    // Clicking the same chevron gives the text back.
    fireEvent.click(shell.querySelector('.cm-org-fold-closed') as HTMLElement);
    await waitFor(() => expect(lines()).toBe(before));
    expect(documentTextOf(editor)).toBe(value);
  });

  it('draws an item as an item, and a number as a number', async () => {
    const value = '- 牛奶\n3. 第三步\n\n之后';
    renderEditor(value);

    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement)!;
    const lines = () =>
      [...editor.querySelectorAll('.cm-line')].map(visibleText);

    act(() => {
      view.dispatch({ selection: { anchor: value.length } });
    });

    /*
     * The reading surface draws `•` for an unordered item and keeps an ordered
     * marker as written (`ADR-0053`). Both are drawn here, and the document is
     * untouched: the bullet is a face on the text, not a rewrite of it.
     */
    await waitFor(() => expect(lines()).toEqual(['• 牛奶', '3. 第三步', '', '之后']));
    expect(documentTextOf(editor)).toBe(value);

    /*
     * The marker is the element, not the line (`ADR-0289`): a caret on the
     * word leaves the bullet drawn, and only a caret at the marker itself
     * brings the `-` back.
     */
    act(() => {
      view.dispatch({ selection: { anchor: 2 } });
    });
    await waitFor(() => expect(lines()).toEqual(['• 牛奶', '3. 第三步', '', '之后']));

    act(() => {
      view.dispatch({ selection: { anchor: 0 } });
    });
    await waitFor(() => expect(lines()).toEqual(['- 牛奶', '3. 第三步', '', '之后']));
    expect(documentTextOf(editor)).toBe(value);
  });

  it('draws the code inside a source block as the language it named', async () => {
    const value = '#+BEGIN_SRC js\nconst x = "hi";\n#+END_SRC\n\n之后';
    renderEditor(value);

    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement)!;

    /*
     * The caret starts on the opening marker, so the block is still source —
     * and the code is coloured anyway: knowing which language a block holds is
     * not something that depends on where the caret is (`ADR-0052`).
     */
    await waitFor(() => {
      expect(editor.querySelector('.text-syntax-keyword')?.textContent).toBe('const');
    });
    expect(editor.querySelector('.text-syntax-string')?.textContent).toBe('"hi"');
    /*
     * Code is drawn in the mono face on both surfaces — the reading surface gets
     * it from `<pre>`, the editor from the panel's own class (`ADR-0055`), which
     * is why the class lives in `org-block-classes.ts` rather than in one host.
     */
    expect(editor.closest('.cm-editor')?.querySelector('.cm-line.font-mono')?.textContent).toBe(
      'const x = "hi";',
    );

    // The source disclosure leaves the code native, so it stays coloured.
    act(() => {
      view.dispatch({ selection: { anchor: value.length } });
    });
    await waitFor(() =>
      expect(editor.querySelector('[data-source-range-toggle]')).toBeInTheDocument(),
    );
    expect(editor.querySelector('.text-syntax-keyword')?.textContent).toBe('const');
    expect(documentTextOf(editor)).toBe(value);
  });

  it('adopts a document the parent replaces', async () => {
    const { rerender } = renderEditor('before');
    const editor = await screen.findByLabelText('编辑条目');
    expect(visibleText(editor)).toBe('before');

    rerender(
      <OrgEditor
        value="after"
        onChange={vi.fn()}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        ariaLabel="编辑条目"
      />,
    );

    // Reverting a cancelled edit goes through this path.
    await waitFor(() => expect(visibleText(editor)).toBe('after'));
  });

  it('leaves plain prose untouched', async () => {
    renderEditor('just a sentence');

    const editor = await screen.findByLabelText('编辑条目');
    await waitFor(() => expect(visibleText(editor)).toBe('just a sentence'));
    expect(editor.querySelector(selectorFor('heading'))).toBeNull();
  });

  /**
   * Replaces the document with `text`, leaving the caret at its end.
   *
   * Typing character by character is unreliable under jsdom, and the caret has
   * to be at the end for Enter to mean "continue this item" rather than "the
   * caret is still inside the marker".
   *
   * @param editor - The editing surface.
   * @param text - Document to type.
   */
  const typeIntoEditor = async (editor: HTMLElement, text: string) => {
    const user = userEvent.setup();
    await user.click(editor);
    await user.keyboard('{Control>}a{/Control}');
    await user.paste(text);
    /*
     * Assert against the document, not the screen. Live preview draws a task
     * line as a checkbox, so its `[ ]` is not in the text any more — and it is
     * the document that has to be right (`ADR-0044`).
     */
    await waitFor(() => expect(documentTextOf(editor)).toBe(text));
  };

  it('continues a checklist item when Enter is pressed', async () => {
    const { onChange } = renderEditor('placeholder');
    const editor = await screen.findByLabelText('编辑条目');
    await typeIntoEditor(editor, '- [ ] buy milk');

    fireEvent.keyDown(editor, { key: 'Enter' });

    // Writing a list should not mean typing the marker again for every line.
    await waitFor(() => expect(changedSource(onChange)).toBe('- [ ] buy milk\n- [ ] '));
  });

  it('numbers an ordered list on', async () => {
    const { onChange } = renderEditor('placeholder');
    const editor = await screen.findByLabelText('编辑条目');
    await typeIntoEditor(editor, '1. first');

    fireEvent.keyDown(editor, { key: 'Enter' });

    await waitFor(() => expect(changedSource(onChange)).toBe('1. first\n2. '));
  });

  it('ends a list when Enter is pressed on an empty item', async () => {
    const { onChange } = renderEditor('placeholder');
    const editor = await screen.findByLabelText('编辑条目');
    await typeIntoEditor(editor, '- [ ] ');

    fireEvent.keyDown(editor, { key: 'Enter' });

    // The way out of a continuation, without reaching for the mouse.
    await waitFor(() => expect(changedSource(onChange)).toBe(''));
  });

  it('has its own undo, which the journal deliberately does not provide', async () => {
    const user = userEvent.setup();
    renderEditor('before');
    const editor = await screen.findByLabelText('编辑条目');

    await user.click(editor);
    await user.keyboard('{Control>}a{/Control}');
    await user.paste('after');
    await waitFor(() => expect(visibleText(editor)).toBe('after'));

    await user.keyboard('{Control>}z{/Control}');

    await waitFor(() => expect(visibleText(editor)).toBe('before'));
  });

  it('draws a video address as the card, and gives the address back for editing', async () => {
    const address = 'https://youtu.be/dQw4w9WgXcQ';
    renderEditor(`前一段。\n\n${address}\n`);
    const editor = await screen.findByLabelText('编辑条目');

    /*
     * The same card the reading surface draws (`F-OE-006`, `ADR-0095`): one
     * component, two hosts. What the card *does* is decided there, not here —
     * this test is about the editor agreeing with the reading surface.
     */
    await waitFor(() => expect(screen.getByText('YouTube 视频')).toBeInTheDocument());
    expect(screen.getByText('播放前不会连网')).toBeInTheDocument();
    expect(document.querySelector('iframe')).toBeNull();

    /*
     * The card stands for the address: the widget is what the line holds, and the
     * address is not also written beside it as source text.
     */
    const card = visibleElement(editor, 'figure');
    const line = card?.closest('.cm-line');
    expect(card === null ? '' : visibleText(card)).toContain(address);
    expect(
      (line === null || line === undefined ? '' : visibleText(line)).replace(
        card === null ? '' : visibleText(card),
        '',
      ),
    ).not.toContain(address);

    // Putting the caret in the line brings the source back, which is what makes
    // the card editable rather than merely pretty (`ADR-0044`).
    const view = EditorView.findFromDOM(editor as HTMLElement);
    act(() => {
      view?.dispatch({ selection: { anchor: view.state.doc.line(3).from } });
    });

    await waitFor(() => expect(visibleText(editor)).toContain(address));
    // The source is back, so the card is gone.
    await waitFor(() => expect(visibleElement(editor, 'figure')).toBeNull());
  });

  it('shows the address itself in source mode', async () => {
    const address = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
    renderEditor(address, 'source');
    const editor = await screen.findByLabelText('编辑条目');

    await waitFor(() => expect(visibleText(editor)).toContain(address));
    expect(screen.queryByText('YouTube 视频')).not.toBeInTheDocument();
  });

  it('offers a handle on every block, and none on a blank line', async () => {
    renderEditor('第一段\n\n- 甲\n- 乙\n');
    const editor = await screen.findByLabelText('编辑条目');

    /*
     * One handle per block, at the block's first line (`F-CI-003` US3 AC1): the
     * paragraph, the two items — and not the blank line between them, which is a
     * block with nothing to pick up.
     */
    const shell = EditorView.findFromDOM(editor as HTMLElement)?.dom;
    await waitFor(() => {
      expect(shell?.querySelectorAll('.cm-org-grip').length).toBe(3);
    });
  });

  it('does not offer block handles on metadata, drawers, or blank lines', async () => {
    renderEditor(
      [
        '#+TITLE: 测试',
        ':PROPERTIES:',
        ':ID: document',
        ':END:',
        '',
        '第一段。',
        '',
        '* 一节',
        ':PROPERTIES:',
        ':ID: heading',
        ':END:',
        '正文。',
      ].join('\n'),
    );
    const editor = await screen.findByLabelText('编辑条目');
    const shell = EditorView.findFromDOM(editor as HTMLElement)?.dom;

    await waitFor(() => {
      expect(shell?.querySelectorAll('.cm-org-grip').length).toBe(3);
    });
  });

  it('moves a block where the hand put it, in one undo step', async () => {
    renderEditor('第一段\n\n- 甲\n- 乙\n');
    const editor = await screen.findByLabelText('编辑条目');

    /*
     * jsdom has no layout, so the two measurements the gesture needs are stated
     * instead: where a pair of coordinates lands in the document, and where a
     * line is on the screen. Everything else — what a block is, where the gap is,
     * what the edit is — is the real code.
     */
    const view = EditorView.findFromDOM(editor);
    expect(view).not.toBeNull();
    const shell = view!.dom;
    await waitFor(() => {
      expect(shell.querySelectorAll('.cm-org-grip').length).toBe(3);
    });

    const document = view?.state.doc;
    const offsetOf = (line: number): number => document?.line(line + 1).from ?? 0;
    const pointer = { line: 3, y: 40 };
    view!.posAtCoords = () => offsetOf(pointer.line);
    view!.coordsAtPos = () =>
      ({ top: pointer.y - 20, bottom: pointer.y + 20, left: 0, right: 0 }) as DOMRect;

    const grips = [...shell.querySelectorAll('.cm-org-grip')];
    const pressed = grips[2] as HTMLElement;
    /*
     * jsdom has no `PointerEvent`, so the gesture is driven with the events it
     * does have: a pointer event is a mouse event with `pointerId` on it, which
     * is exactly what the handlers look for.
     */
    const pointerEvent = (type: string): Event => {
      const event = new MouseEvent(type, { bubbles: true, clientX: 10, clientY: 40 });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      return event;
    };
    pressed.dispatchEvent(pointerEvent('pointerdown'));
    expect(view?.state.doc.toString()).toBe('第一段\n\n- 甲\n- 乙\n');
    expect(shell.querySelectorAll('.cm-org-drag-source').length).toBe(1);

    // Now the pointer is in the top half of the first item: the slot above it.
    pointer.line = 2;
    pressed.dispatchEvent(pointerEvent('pointermove'));
    expect(shell.querySelectorAll('.cm-org-drop-above').length).toBe(1);

    pressed.dispatchEvent(pointerEvent('pointerup'));

    await waitFor(() => expect(documentTextOf(editor)).toBe('第一段\n\n- 乙\n- 甲\n'));
    // The gap it already sat in is not a move: that is how a hand says never mind.
    expect(shell.querySelectorAll('.cm-org-drag-source').length).toBe(0);
  });

  it('carries a block to the note whose tab it was dropped on', async () => {
    /*
     * A block can leave this document (`F-CI-003` US-CI-003.4, `ADR-0111`): the
     * hand picks it up as always, and lets go over another note's tab — which
     * the gesture finds by asking the document what is under the pointer, since
     * a captured pointer never delivers events to the strip.
     */
    const moved = vi.fn();
    render(
      <OrgEditor
        value={'第一段\n\n- 甲\n- 乙\n'}
        onChange={vi.fn()}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        ariaLabel="编辑条目"
        noteSlug="这篇"
        onMoveBlockToNote={moved}
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    expect(view).not.toBeNull();
    const shell = view!.dom;
    await waitFor(() => expect(shell.querySelectorAll('.cm-org-grip').length).toBe(3));

    // A tab drawn the way the strip draws one, standing for another note.
    const tab = document.createElement('li');
    tab.setAttribute('data-org-note-drop', '别处');
    document.body.append(tab);
    document.elementFromPoint = vi.fn(() => tab) as unknown as typeof document.elementFromPoint;

    const doc = view?.state.doc;
    view!.posAtCoords = () => doc?.line(3).from ?? 0;
    const grips = [...shell.querySelectorAll('.cm-org-grip')];
    const pointerEvent = (type: string): Event => {
      const event = new MouseEvent(type, { bubbles: true, clientX: 300, clientY: 30 });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      return event;
    };

    (grips[1] as HTMLElement).dispatchEvent(pointerEvent('pointerdown'));
    (grips[1] as HTMLElement).dispatchEvent(pointerEvent('pointermove'));

    // The note under the drag says so, and no gap is drawn in this document:
    // there is nothing to drop *here* while the pointer is over a tab.
    expect(tab).toHaveAttribute('data-org-note-drop-over');
    expect(shell.querySelectorAll('.cm-org-drop-above').length).toBe(0);

    (grips[1] as HTMLElement).dispatchEvent(pointerEvent('pointerup'));

    expect(moved).toHaveBeenCalledWith('别处', { from: 2, to: 2 }, false);
    // The text is not touched: the page moves it, and the file holds the truth.
    expect(documentTextOf(editor)).toBe('第一段\n\n- 甲\n- 乙\n');
    expect(tab).not.toHaveAttribute('data-org-note-drop-over');
    /*
     * Put the document back: the hit test is a stub on `document`, and a tab left
     * behind would be "under the pointer" for every test after this one.
     */
    delete (document as Partial<Document>).elementFromPoint;
    tab.remove();
  });

  it('copies instead of moving while Option is held', async () => {
    /*
     * Apple's rule (`ADR-0112`): a drop within one container moves, and holding
     * Option makes it a copy — "copied content exists in both locations" (R71).
     */
    renderEditor('第一段\n\n- 甲\n- 乙\n');
    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    expect(view).not.toBeNull();
    const shell = view!.dom;
    await waitFor(() => expect(shell.querySelectorAll('.cm-org-grip').length).toBe(3));

    const doc = view?.state.doc;
    /**
     * Which line a coordinate lands on, stated by the test.
     *
     * It moves during the drag: the handle that was pressed decides *what* is
     * lifted, and where the pointer is decides *where* it lands.
     */
    let pointerLine = 0;
    // `Text.line` counts from one; the pointer is over the first list item.
    view!.posAtCoords = () => doc?.line(pointerLine + 1).from ?? 0;
    view!.coordsAtPos = () => ({ top: 20, bottom: 40, left: 0, right: 0 }) as DOMRect;
    const pointerEvent = (type: string, alt = false): Event => {
      const event = new MouseEvent(type, {
        bubbles: true,
        clientX: 10,
        clientY: 20,
        altKey: alt,
      });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      return event;
    };
    const grips = [...shell.querySelectorAll('.cm-org-grip')];
    const pressed = grips[0] as HTMLElement;

    pressed.dispatchEvent(pointerEvent('pointerdown'));
    pointerLine = 2;
    pressed.dispatchEvent(pointerEvent('pointermove', true));
    // Holding Option, the gap is drawn dashed: the block stays where it is.
    expect(shell.querySelectorAll('.cm-org-drop-copy').length).toBe(1);

    pressed.dispatchEvent(pointerEvent('pointerup', true));

    // The paragraph is in both places, and the copy is where the hand put it.
    await waitFor(() => expect(documentTextOf(editor)).toBe('第一段\n\n第一段\n- 甲\n- 乙\n'));
  });

  it('scrolls the box under the pointer when a block is held at its edge', async () => {
    /*
     * "The content can automatically scroll as people move the item over it"
     * (R71, `ADR-0113`): without this, carrying a block from the top of a long
     * note to the bottom is two gestures and a scroll wheel in the middle.
     */
    renderEditor('第一段\n\n- 甲\n- 乙\n');
    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    expect(view).not.toBeNull();
    const shell = view!.dom;
    await waitFor(() => expect(shell.querySelectorAll('.cm-org-grip').length).toBe(3));

    // A pane that can scroll, with the pointer near its foot.
    const scroller = document.createElement('div');
    Object.defineProperty(scroller, 'clientHeight', { value: 200 });
    Object.defineProperty(scroller, 'scrollHeight', { value: 1000 });
    scroller.style.overflowY = 'auto';
    scroller.getBoundingClientRect = () => ({ top: 0, bottom: 200, height: 200 }) as DOMRect;
    const inside = document.createElement('p');
    scroller.append(inside);
    document.body.append(scroller);
    document.elementFromPoint = vi.fn(() => inside) as unknown as typeof document.elementFromPoint;

    const doc = view?.state.doc;
    view!.posAtCoords = () => doc?.line(3).from ?? 0;
    const pointerEvent = (type: string): Event => {
      const event = new MouseEvent(type, { bubbles: true, clientX: 10, clientY: 194 });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      return event;
    };
    const pressed = [...shell.querySelectorAll('.cm-org-grip')][0] as HTMLElement;
    pressed.dispatchEvent(pointerEvent('pointerdown'));
    pressed.dispatchEvent(pointerEvent('pointermove'));

    await waitFor(() => expect(scroller.scrollTop).toBeGreaterThan(0));
    // The drag is still in the air, and it followed the content it scrolled.
    expect(shell.querySelectorAll('.cm-org-drag-source').length).toBe(1);
    const scrolled = scroller.scrollTop;

    pressed.dispatchEvent(pointerEvent('pointerup'));
    await new Promise((resolve) => {
      setTimeout(resolve, 60);
    });

    // Let go, and the box stops moving: nothing keeps scrolling after a drop.
    expect(scroller.scrollTop).toBe(scrolled);
    // Put the document back: a stubbed hit test would be the next test's pane.
    delete (document as Partial<Document>).elementFromPoint;
    scroller.remove();
  });

  it('carries every block a selection touches, not only the one under the handle', async () => {
    /*
     * `US-OE-001.5`: a text editor's multi-select is the selection, so three
     * paragraphs picked out are three blocks to move — and the handle on any one
     * of them carries all of them (`ADR-0114`).
     */
    renderEditor('甲。\n\n乙。\n\n丙。\n\n丁。\n');
    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    expect(view).not.toBeNull();
    const shell = view!.dom;
    await waitFor(() => expect(shell.querySelectorAll('.cm-org-grip').length).toBe(4));

    const doc = view!.state.doc;
    // A selection from inside the first paragraph to inside the third.
    act(() => {
      view!.dispatch({
        selection: { anchor: doc.line(1).from + 1, head: doc.line(5).from + 1 },
      });
    });

    view!.posAtCoords = () => doc.line(1).from;
    view!.coordsAtPos = () => ({ top: 200, bottom: 220, left: 0, right: 0 }) as DOMRect;
    const pointerEvent = (type: string): Event => {
      // The foot of the last block, which is the gap below it.
      const event = new MouseEvent(type, { bubbles: true, clientX: 10, clientY: 215 });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      return event;
    };
    const pressed = [...shell.querySelectorAll('.cm-org-grip')][0] as HTMLElement;
    pressed.dispatchEvent(pointerEvent('pointerdown'));

    /*
     * Everything between the ends is held back, blank lines included: a carry is
     * one run of lines, and the gaps inside it travel with the blocks they
     * separate.
     */
    expect(shell.querySelectorAll('.cm-org-drag-source').length).toBe(5);

    // The hand goes to the foot of the last block: below everything, so the
    // carried run lands there in one edit.
    view!.posAtCoords = () => doc.line(7).from;
    pressed.dispatchEvent(pointerEvent('pointermove'));
    pressed.dispatchEvent(pointerEvent('pointerup'));

    await waitFor(() =>
      expect(documentTextOf(editor)).toBe('丁。\n\n甲。\n\n乙。\n\n丙。\n'),
    );
  });

  it('extends the pick when a handle is shift-clicked, the way a list does', async () => {
    renderEditor('甲。\n\n乙。\n\n丙。\n');
    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    expect(view).not.toBeNull();
    const shell = view!.dom;
    await waitFor(() => expect(shell.querySelectorAll('.cm-org-grip').length).toBe(3));

    const doc = view!.state.doc;
    // The caret is in the first paragraph; shift-clicking the third's handle
    // picks the blocks between them.
    act(() => {
      view!.dispatch({ selection: { anchor: doc.line(1).from + 1 } });
    });
    view!.posAtCoords = () => doc.line(5).from;
    view!.coordsAtPos = () => ({ top: 0, bottom: 20, left: 0, right: 0 }) as DOMRect;

    const press = (element: HTMLElement, shift: boolean): Event => {
      const event = new MouseEvent('pointerdown', {
        bubbles: true,
        clientX: 10,
        clientY: 10,
        shiftKey: shift,
      });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      element.dispatchEvent(event);
      return event;
    };
    press([...shell.querySelectorAll('.cm-org-grip')][2] as HTMLElement, true);

    // The selection now covers the first to the third block.
    expect(view!.state.selection.main.from).toBe(doc.line(1).from);
    expect(view!.state.selection.main.to).toBe(doc.line(5).from + doc.line(5).length);
    expect(shell.querySelectorAll('.cm-org-drag-source').length).toBe(5);
  });

  describe('values drawn as shapes', () => {
    /** The editor's own lines, which is the screen rather than the document. */
    const linesOf = (editor: HTMLElement): string[] =>
      [...editor.querySelectorAll('.cm-line')].map(visibleText);

    const renderWithValues = (value: string, renderValues: boolean) => {
      const calls = { onChange: vi.fn(), onSave: vi.fn(), onCancel: vi.fn() };
      const view = render(
        <OrgEditor
          value={value}
          onChange={calls.onChange}
          onSave={calls.onSave}
          onCancel={calls.onCancel}
          ariaLabel="编辑条目"
          renderValues={renderValues}
        />,
      );
      return { ...calls, rerender: view.rerender };
    };

    it('draws the values as what they mean without rewriting the file', async () => {
      /*
       * The caret starts on the last line, where there is nothing to reveal:
       * live preview draws the line the caret is on as it is written, and this
       * is a test about the lines it is not on.
       */
      const value = '* TODO [#A] 写东西 :工作:\n开会 <2026-09-21 Mon 09:12>\n';
      renderWithValues(value, true);

      const editor = await screen.findByLabelText('编辑条目');
      const view = EditorView.findFromDOM(editor as HTMLElement)!;
      act(() => {
        view.dispatch({ selection: { anchor: value.length } });
      });
      /*
       * The screen says what the values say — the brackets and the colons are
       * punctuation, and the moment is spoken the way the reading surface speaks
       * it (`ADR-0257`).
       */
      await waitFor(() =>
        expect(linesOf(editor)).toEqual([
          'TODO #A 写东西 工作',
          '开会 2026年9月21日 周一 09:12',
          '',
        ]),
      );
      // And the document is untouched: a view that rewrote it would be an editor
      // that edits while it renders (`ADR-0002`).
      expect(documentTextOf(editor)).toBe(value);
    });

    it('shows the file’s own spelling when the workspace has not asked', async () => {
      const value = '* TODO [#A] 写东西 :工作:\n';
      renderWithValues(value, false);

      const editor = await screen.findByLabelText('编辑条目');
      const view = EditorView.findFromDOM(editor as HTMLElement)!;
      act(() => {
        view.dispatch({ selection: { anchor: value.length } });
      });

      await waitFor(() => expect(linesOf(editor)).toEqual(['TODO [#A] 写东西 :工作:', '']));
      expect(documentTextOf(editor)).toBe(value);
    });

    it('brings an element’s spelling back while the caret is inside it', async () => {
      const value = '开会 <2026-09-21 Mon 09:12> 别忘了';
      renderWithValues(value, true);

      const editor = await screen.findByLabelText('编辑条目');
      await waitFor(() => expect(linesOf(editor)).toEqual(['开会 2026年9月21日 周一 09:12 别忘了']));

      const view = EditorView.findFromDOM(editor as HTMLElement)!;
      act(() => {
        // Inside the stamp: the element the caret is in is the one that shows its
        // source, which is what keeps the value editable (`ADR-0044`).
        view.dispatch({ selection: { anchor: value.indexOf('2026') } });
      });

      await waitFor(() =>
        expect(linesOf(editor)).toEqual(['开会 <2026-09-21 Mon 09:12> 别忘了']),
      );
      expect(documentTextOf(editor)).toBe(value);
    });

    it('follows the setting while the editor is open, keeping the caret', async () => {
      const { rerender } = renderWithValues('开会 <2026-09-21 Mon 09:12>', false);

      const editor = await screen.findByLabelText('编辑条目');
      const view = EditorView.findFromDOM(editor as HTMLElement)!;
      act(() => {
        view.dispatch({ selection: { anchor: '开会'.length } });
      });

      rerender(
        <OrgEditor
          value="开会 <2026-09-21 Mon 09:12>"
          onChange={() => undefined}
          onSave={() => undefined}
          onCancel={() => undefined}
          ariaLabel="编辑条目"
          renderValues
        />,
      );

      // A change of view, not a loss of place: the caret is where it was.
      await waitFor(() => expect(linesOf(editor)).toEqual(['开会 2026年9月21日 周一 09:12']));
      expect(EditorView.findFromDOM(editor as HTMLElement)!.state.selection.main.anchor).toBe(
        '开会'.length,
      );
    });
  });

  it('reports transaction ranges before the settled snapshot', async () => {
    const onDocumentChange = vi.fn();
    const ref = createRef<OrgEditorHandle>();
    render(
      <OrgEditor
        ref={ref}
        value="first"
        onChange={vi.fn()}
        onDocumentChange={onDocumentChange}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        ariaLabel="编辑条目"
      />,
    );

    await screen.findByLabelText('编辑条目');
    ref.current?.replaceRange(0, 5, 'older');

    await waitFor(() => expect(onDocumentChange).toHaveBeenCalled());
    const change = onDocumentChange.mock.lastCall?.[0] as
      | {
          readonly doc: { sliceString: (from: number, to: number) => string };
          readonly ranges: readonly {
            readonly fromA: number;
            readonly toA: number;
            readonly fromB: number;
            readonly toB: number;
          }[];
        }
      | undefined;
    expect(change?.doc.sliceString(0, 5)).toBe('older');
    expect(change?.ranges).toEqual([
      { fromA: 0, toA: 5, fromB: 0, toB: 5 },
    ]);
  });

  it('applies host changes without rebuilding the editor', async () => {
    const ref = createRef<OrgEditorHandle>();
    render(
      <OrgEditor
        ref={ref}
        value="current"
        onChange={vi.fn()}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        ariaLabel="编辑条目"
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement);

    ref.current?.applyChanges(
      [{ from: 0, to: 0, insert: 'older\n\n' }],
      { preserveViewport: true },
    );

    await waitFor(() =>
      expect(documentTextOf(editor)).toBe('older\n\ncurrent'),
    );
    expect(EditorView.findFromDOM(editor as HTMLElement)).toBe(view);
  });

  it('draws host decorations in the editor compartment', async () => {
    const hostDecoration = EditorView.decorations.of(
      Decoration.set([
        Decoration.line({
          attributes: { 'data-host-decoration': 'true' },
        }).range(0),
      ]),
    );
    render(
      <OrgEditor
        value="* A heading"
        onChange={vi.fn()}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        ariaLabel="编辑条目"
        editorExtensions={hostDecoration}
      />,
    );
    const editor = await screen.findByLabelText('编辑条目');

    await waitFor(() =>
      expect(
        editor.querySelector('[data-host-decoration="true"]'),
      ).not.toBeNull(),
    );
  });
});
