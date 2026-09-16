import { describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { foldable } from '@codemirror/language';
import { readCorpusCases } from '@orgdown/orgdown-fixtures';
import { orgDecorations, orgEditorExtensions } from './editor-extensions';
import { WidgetHost } from './widget-host';
import { orgFolding } from './folding';

/*
 * The corpus, opened in the editor itself.
 *
 * `org-corpus.test.ts` reads the same fixtures with the parsers the editor is
 * built on; this file reads them with the editor — the state, the extensions and
 * the folding service — because those are what a person actually meets. The
 * corpus is hundreds of fragments written to be awkward (a headline with no
 * space after the stars, an unclosed LaTeX fragment, a drawer with no `:END:`),
 * and the promise being checked is the one the product makes about them: **the
 * file opens, reads, and folds, and not one character of it is rewritten**
 * (`ADR-0002`).
 */
const CORPUS = await readCorpusCases();

/** The callbacks the editor needs to exist; none of them is used here. */
const callbacks = () => ({
  onSave: () => undefined,
  onCancel: () => undefined,
});

/**
 * Folds every line of a document, the way the editor's gutter asks.
 * @param text - Document text.
 * @returns Every fold range the service offered, with the line it came from.
 */
const foldsOf = (text: string): readonly { readonly line: number; readonly to: number }[] => {
  const state = EditorState.create({ doc: text, extensions: [...orgFolding()] });
  const ranges: { readonly line: number; readonly to: number }[] = [];

  for (let line = 1; line <= state.doc.lines; line += 1) {
    const target = state.doc.line(line);
    const range = foldable(state, target.from, target.to);
    if (range !== null) {
      ranges.push({ line, to: range.to });
    }
  }
  return ranges;
};

describe('the editor opens every fixture', () => {
  it('has a corpus big enough for that to mean something', () => {
    expect(CORPUS.length).toBeGreaterThan(300);
  });

  it('leaves the text exactly as it found it', () => {
    // The editor is a view of a file, not a normaliser of one. A fixture that
    // came back different would be a file rewritten by opening it.
    for (const fixture of CORPUS) {
      const state = EditorState.create({
        doc: fixture.text,
        extensions: [...orgEditorExtensions(callbacks, orgDecorations('source', { host: new WidgetHost(), canDrawAttachments: false }))],
      });

      expect(state.doc.toString(), fixture.path).toBe(fixture.text);
    }
  });
});

describe('folding the corpus', () => {
  it('only ever offers a range inside the document', () => {
    const failures: string[] = [];

    for (const fixture of CORPUS) {
      const state = EditorState.create({ doc: fixture.text, extensions: [...orgFolding()] });
      const length = state.doc.length;

      for (const fold of foldsOf(fixture.text)) {
        if (fold.to <= 0 || fold.to > length) {
          failures.push(`${fixture.path}:${fold.line} folds outside the document`);
        }
      }
    }

    expect(failures).toEqual([]);
  });

  it('folds the documents that have structure, and is quiet about the ones that do not', () => {
    /*
     * Both halves matter. A corpus of one-line fragments would make "folds
     * nothing" pass for the wrong reason, and a fold offered on a line with
     * nothing under it is a gutter marker that does nothing when clicked.
     */
    let foldedCases = 0;
    const failures: string[] = [];

    for (const fixture of CORPUS) {
      const folds = foldsOf(fixture.text);
      if (folds.length === 0) {
        continue;
      }
      foldedCases += 1;

      const lines = fixture.text.split('\n');
      for (const fold of folds) {
        const line = lines[fold.line - 1] ?? '';
        const body = lines.slice(fold.line).join('\n').trim();

        // Something is being hidden: either the line is a heading with a
        // subtree, or a drawer with a body. Anything else is a marker over air.
        const isHeading = /^\*+\s/.test(line);
        const isDrawer = /^\s*:[A-Za-z0-9_-]+:\s*$/.test(line);
        if (!isHeading && !isDrawer) {
          failures.push(`${fixture.path}:${fold.line} folds a line that is neither`);
        }
        if (body === '') {
          failures.push(`${fixture.path}:${fold.line} folds an empty body`);
        }
      }
    }

    expect(failures).toEqual([]);
    // The corpus has whole documents in it (S01, IT01, the preview suites), so a
    // meaningful share of it has to fold.
    expect(foldedCases).toBeGreaterThan(20);
  });

  it('keeps a drawer\u2019s :END: on screen when the drawer folds', () => {
    const text = ['* Task', '  :LOGBOOK:', '  CLOCK: [2026-09-14 Mon 09:00]--[10:00] => 1:00', '  :END:', ''].join(
      '\n',
    );
    const state = EditorState.create({ doc: text, extensions: [...orgFolding()] });
    const drawerLine = state.doc.line(2);
    const range = foldable(state, drawerLine.from, drawerLine.to);

    expect(range).not.toBeNull();
    expect(state.doc.sliceString(range?.from ?? 0, range?.to ?? 0)).not.toContain(':END:');
  });
});

describe('mounting the corpus in a real editor', () => {
  it('renders the awkward documents without touching them', () => {
    /*
     * The state-level checks above never instantiate the view plugins, which is
     * where highlighting happens. These suites are the ones written to break a
     * highlighter: unclosed markup, nested blocks, LaTeX, tables inside cells.
     */
    const suites = ['F01-', 'F04-', 'F06-', 'F14-', 'F17-', 'F18-', 'IT01-', 'IT02-'];
    const cases = CORPUS.filter((fixture) => suites.some((suite) => fixture.path.startsWith(suite)));
    expect(cases.length).toBeGreaterThan(40);

    for (const fixture of cases) {
      const parent = document.createElement('div');
      document.body.append(parent);
      const view = new EditorView({
        doc: fixture.text,
        extensions: [...orgEditorExtensions(callbacks, orgDecorations('source', { host: new WidgetHost(), canDrawAttachments: false }))],
        parent,
      });

      try {
        expect(view.state.doc.toString(), fixture.path).toBe(fixture.text);
      } finally {
        view.destroy();
        parent.remove();
      }
    }
  });
});
