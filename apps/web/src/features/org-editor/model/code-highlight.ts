import {
  RangeSetBuilder,
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
} from '@codemirror/state';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import { cachedHighlights, ensureHighlights } from '@orgdown/orgdown-code';
import { previewBlocks, type PreviewBlock } from './live-preview';

/** A delimited block, which is the only kind that can carry a language. */
type DelimitedBlock = Extract<PreviewBlock, { readonly kind: 'delimited' }>;

/**
 * What the editor draws for a source block, and what it is still waiting for.
 *
 * `wanted` is the part that makes a grammar arrive at all: the decoration pass
 * cannot load anything (it runs inside a state update), so it records the
 * languages it would have liked to have, and the plugin below fetches them and
 * asks for one more pass.
 */
interface CodeDecorationState {
  readonly decorations: DecorationSet;
  /** Blocks whose grammar is not here yet, with the code they are waiting on. */
  readonly missing: readonly CodeRequest[];
}

/** A block that would be coloured if its grammar were here. */
interface CodeRequest {
  /** Everything after `#+BEGIN_SRC`. */
  readonly argument: string;
  /** The block's contents, as they are written. */
  readonly code: string;
}

/** Dispatched once a grammar has arrived, to ask for one more decoration pass. */
const codeLanguageLoaded = StateEffect.define<null>();

/**
 * Where a block's contents start and end, as line numbers, or `null`.
 *
 * The opening marker is a line and so is the closing one; what is drawn with the
 * language's grammar is what sits between them. An unclosed block runs to the
 * end of the file, which is where its contents end too.
 *
 * @param block - A delimited block from {@link previewBlocks}.
 * @returns One-based line numbers of the first and last content lines.
 */
const contentLines = (
  block: DelimitedBlock,
): { readonly first: number; readonly last: number } => ({
  first: block.startLine + 2,
  last: block.endMarker === null ? block.endLine + 1 : block.endLine,
});

/**
 * The marks that colour every source block in the document.
 *
 * Read from the whole document rather than the viewport, because a state field
 * has no viewport to read. What that costs is bounded on both sides: only
 * languages that have already been loaded are parsed here, and the limit in
 * `code-highlight.ts` keeps a block nobody can read in one screen out of the
 * per-keystroke work.
 *
 * @param state - The editor state to read.
 * @returns The decorations and the languages still missing.
 */
const codeDecorations = (state: EditorState): CodeDecorationState => {
  const text = state.doc.toString();
  const builder = new RangeSetBuilder<Decoration>();
  const missing: CodeRequest[] = [];
  const asked = new Set<string>();

  for (const block of previewBlocks(text)) {
    if (block.kind !== 'delimited' || block.name !== 'SRC') {
      continue;
    }

    const { first, last } = contentLines(block);
    if (first > last || last > state.doc.lines) {
      continue;
    }
    const bodyFrom = state.doc.line(first).from;
    const bodyTo = state.doc.line(last).to;
    const code = state.doc.sliceString(bodyFrom, bodyTo);

    const spans = cachedHighlights(block.argument, code);
    if (spans === null) {
      /*
       * Either the language is not loaded yet, or this block names none at all.
       * Asking for a grammar that does not exist is answered with `null`, so the
       * two cases do not need telling apart here.
       */
      const key = `${block.argument}\u0000${code}`;
      if (!asked.has(key)) {
        asked.add(key);
        missing.push({ argument: block.argument, code });
      }
      continue;
    }

    for (const span of spans) {
      builder.add(
        bodyFrom + span.from,
        bodyFrom + span.to,
        Decoration.mark({ class: span.classes }),
      );
    }
  }

  return { decorations: builder.finish(), missing };
};

/**
 * A block of code is drawn as the language its marker named (`ADR-0052`).
 *
 * The same decision the reading surface makes, with the same module deciding
 * what a `const` looks like — the editor is where code is written, so it is the
 * last place that should be showing it as a grey slab.
 *
 * @returns The extension to install in the editor.
 */
export const orgCodeHighlighting = (): Extension => {
  const field = StateField.define<CodeDecorationState>({
    create: (state) => codeDecorations(state),
    update: (value, transaction) =>
      transaction.docChanged ||
      transaction.effects.some((effect) => effect.is(codeLanguageLoaded))
        ? codeDecorations(transaction.state)
        : value,
  });

  /*
   * The half that can wait. A grammar is a chunk of JavaScript, so fetching one
   * is asynchronous; this is what turns "the block would like a grammar" into
   * "the block has one", one dispatch later.
   */
  const loader = ViewPlugin.fromClass(
    class {
      private destroyed = false;
      /* Blocks already asked about, so a grammar that never arrives is asked
         for once rather than on every keystroke. */
      private readonly asked = new Set<string>();
      private readonly view: EditorView;

      constructor(view: EditorView) {
        this.view = view;
        this.startLanguages();
      }

      update(update: ViewUpdate): void {
        if (update.docChanged) {
          this.startLanguages();
        }
      }

      destroy(): void {
        this.destroyed = true;
      }

      private startLanguages(): void {
        for (const request of this.view.state.field(field).missing) {
          const key = `${request.argument}\u0000${request.code}`;
          if (this.asked.has(key)) {
            continue;
          }
          this.asked.add(key);
          void ensureHighlights(request.argument, request.code).then((drawn) => {
            // A block that named a language we do not have stays plain, which is
            // what it already is.
            if (!drawn || this.destroyed) {
              return;
            }
            this.view.dispatch({ effects: codeLanguageLoaded.of(null) });
          });
        }
      }
    },
  );

  return [field, EditorView.decorations.from(field, (value) => value.decorations), loader];
};
