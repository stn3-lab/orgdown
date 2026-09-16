import {
  analyzeHeading,
  documentBlocks,
  headingPrefixLength,
  listItemOf,
  loneVideoEmbedOf,
  mediaKindOf,
  noteReference,
  parseInlineLink,
  readInclude,
  tableContent,
  tokenizeOrgLine,
  type IncludeDirective,
  type OrgCheckbox,
  type TableContent,
  type TodoKeywordSet,
  type VideoEmbed,
} from '@orgdown/orgdown-core';
import { classifyLink, type LinkAction } from '@/shared/lib/org/classify-link';
import { slugOfName, type ResolveNoteName } from '@/shared/lib/org/note-names';

/**
 * A range of the document.
 *
 * Deliberately not CodeMirror's own type: what to show is a decision about Org,
 * and it is easier to trust when it can be read and tested without a view.
 */
interface Range {
  readonly from: number;
  readonly to: number;
}

/**
 * What live preview does with one piece of syntax.
 *
 * Every variant carries `element`: the thing the syntax belongs to. It is what
 * makes the mode behave the way Obsidian's does — the source of an element is
 * shown while the caret is inside *that element*, and drawn everywhere else
 * (`docs/design/obsidian-alignment.md`). For emphasis that is the emphasised
 * span, for a link the link, and for a heading or a task line the whole line,
 * because that is what the thing is.
 *
 * A union rather than one shape with optional fields, so that a caller which
 * forgets to handle a case fails to compile rather than drawing nothing.
 */
export type PreviewSpan =
  /**
   * A line that is only a video address, drawn as the card the reading surface
   * draws (`F-OE-006` US2, `ADR-0095`).
   *
   * The element is the whole line, so the address comes back the moment the
   * caret is in it — the rule that makes live preview editable rather than
   * merely pretty (`ADR-0044`).
   */
  | {
      readonly kind: 'embed';
      readonly from: number;
      readonly to: number;
      readonly element: Range;
      readonly embed: VideoEmbed;
    }
  /** Punctuation the text does not need: markers, stars, delimiters. */
  | { readonly kind: 'hide'; readonly from: number; readonly to: number; readonly element: Range }
  /** A link drawn as what it reads as. */
  | {
      readonly kind: 'label';
      readonly from: number;
      readonly to: number;
      readonly element: Range;
      readonly label: string;
      readonly isExternal: boolean;
      /**
       * The `orgdown://` reference the label stands for, or `null` when the
       * target is not ours.
       *
       * Carried so the drawn label can say what it points at: a hover preview
       * works from the rendered link, and the widget is the only place that
       * still knows the target once the brackets are hidden (`ADR-0056`). A
       * bare name the document does not claim is the reference for a note of
       * that name (`ADR-0151`); a name the document *does* claim belongs to a
       * `#+NAME:` block of it (`ADR-0018`), so there is nowhere to go and this
       * stays `null`.
       */
      readonly reference: string | null;
    }
  /** A link to an attachment, drawn as the attachment (`F-CI-002`). */
  | {
      readonly kind: 'media';
      readonly from: number;
      readonly to: number;
      readonly element: Range;
      readonly path: string;
      readonly label: string | null;
    }
  /** A checkbox, drawn as something that can be ticked. */
  | {
      readonly kind: 'checkbox';
      readonly from: number;
      readonly to: number;
      readonly element: Range;
      readonly state: OrgCheckbox;
    }
  /**
   * A list item's marker, drawn as the bullet the reading surface draws
   * (`ADR-0053`).
   *
   * Only the unordered markers: `3.` is a number somebody chose, and a bullet
   * would throw it away.
   */
  | {
      readonly kind: 'bullet';
      readonly from: number;
      readonly to: number;
      readonly element: Range;
    };

/**
 * Whether the caret or selection touches an element.
 *
 * Inclusive at both ends, which is the rule that reads right at the edges: a
 * heading is the line, so a caret at the end of `** ` has to count as being in
 * it — otherwise someone who inserts a heading watches its markers vanish, and
 * a task line keeps its source while it is the line being edited.
 *
 * One rule for every element, because two rules would be a thing to remember
 * rather than a thing to see.
 */
const overlaps = (range: Range, other: Range): boolean =>
  range.from <= other.to && range.to >= other.from;

/** The names of a document that has not been read, for the callers that pass none. */
const NO_NAMES: ReadonlySet<string> = new Set();

/**
 * The reference a drawn link points at, or `null` when it points at nothing.
 *
 * One rule, asked once per link: our own target already is a reference, a bare
 * name is the reference for a note of that name (`ADR-0151`) — and everything
 * else, including a name this document's own `#+NAME:` block claimed, is not a
 * place the editor can go (`ADR-0018`).
 *
 * @param action - What the link's target turned out to be.
 * @param names - Names this document's own named blocks claimed.
 * @returns The reference, or `null`.
 */
export const referenceOf = (
  action: LinkAction | null,
  names: ReadonlySet<string>,
  resolveName: ResolveNoteName = slugOfName,
): string | null => {
  if (action === null) {
    return null;
  }
  if (action.kind === 'internal') {
    return action.reference;
  }
  if (action.kind !== 'name') {
    return null;
  }
  return names.has(action.name.trim().toLowerCase())
    ? null
    : noteReference(resolveName(action.name));
};

/**
 * The syntax a line does not need to show while the caret is elsewhere.
 *
 * Only what can be left out without losing the text: emphasis markers, the
 * stars of a heading, and the brackets and target of a link that has a
 * description. Everything else — tags, timestamps, properties, checkboxes — is
 * either information or something the user is likely to be editing, and hiding
 * it would be the editor deciding what the reader may see.
 *
 * @param line - A single line of Org text.
 * @param keywords - Keywords the document declared; Org's defaults when absent.
 * @param names - The names this document's own `#+NAME:` blocks claimed, from
 *   `namedBlockNames`. A bare `[[name]]` is a note called that, unless one of
 *   these claims the name (`ADR-0018`, `ADR-0151`).
 * @param resolveName - Which note a written name points at (`ADR-0153`);
 *   omitted means the name's own slug.
 * @returns Spans to consider hiding, in ascending order.
 */
export const previewSpans = (
  line: string,
  keywords?: TodoKeywordSet,
  names: ReadonlySet<string> = NO_NAMES,
  resolveName: ResolveNoteName = slugOfName,
): readonly PreviewSpan[] => {
  /*
   * A video address is answered before anything else, and it is the whole answer
   * for that line: the card replaces the address, and there is nothing else on
   * the line — a lone address *is* the line.
   */
  const video = loneVideoEmbedOf(line);
  if (video !== null) {
    return [
      {
        kind: 'embed',
        from: 0,
        to: line.length,
        element: { from: 0, to: line.length },
        embed: video,
      },
    ];
  }

  const tokens = keywords === undefined ? tokenizeOrgLine(line) : tokenizeOrgLine(line, keywords);
  const spans: PreviewSpan[] = [];
  const wholeLine: Range = { from: 0, to: line.length };
  const hide = (from: number, to: number, element: Range = wholeLine): PreviewSpan => ({
    kind: 'hide',
    from,
    to,
    element,
  });

  /*
   * The stars of a heading. Org writes the level as punctuation; the level is
   * also drawn as type, so hiding them loses nothing a reader needs.
   *
   * The space between the stars and the title goes with them: Org requires it
   * (`* Title` is a heading, `*Title` is not), and leaving it behind would draw
   * every heading as if it were indented by one space.
   */
  const heading = tokens.find((token) => token.kind === 'heading');
  if (heading !== undefined) {
    const prefix = headingPrefixLength(line) || heading.end;
    spans.push(hide(heading.start, Math.min(prefix, line.length)));
  }

  /*
   * A list item is an item on both surfaces, or the two disagree about the same
   * line. The reading surface has drawn a bullet for a while; the editor drew
   * the marker. The indentation is left alone either way, so a nested item still
   * sits under its parent, and the line is the element — putting the caret there
   * brings the `-` back for editing.
   */
  const item = listItemOf(line);
  if (item !== null && !item.ordered && item.marker.length > 0) {
    const from = item.indent.length;
    spans.push({ kind: 'bullet', from, to: from + item.marker.length, element: wholeLine });
  }

  for (let index = 0; index < tokens.length; index += 1) {
    const marker = tokens[index];
    if (marker.kind !== 'emphasis-marker') {
      continue;
    }

    /*
     * An emphasised span is exactly three tokens — marker, contents, marker —
     * because that is how the tokenizer splits it (`ADR-0043`). Reading them as
     * a group here is what keeps the two markers revealed together: half an
     * emphasis would be a syntax error on screen.
     */
    const contents = tokens[index + 1];
    const closing = tokens[index + 2];
    if (
      contents === undefined ||
      closing === undefined ||
      !contents.kind.startsWith('emphasis-') ||
      closing.kind !== 'emphasis-marker'
    ) {
      continue;
    }

    const element: Range = { from: marker.start, to: closing.end };
    spans.push(hide(marker.start, marker.end, element));
    spans.push(hide(closing.start, closing.end, element));
  }

  for (const token of tokens) {
    /*
     * A verbatim or code span keeps its contents and loses its delimiters, the
     * same way an emphasis does. The chip's background already says "this is
     * literal", so the `=` would only be punctuation on screen — and the
     * exporter has always written these without them.
     */
    if (token.kind === 'code' && token.end - token.start > 1) {
      const element: Range = { from: token.start, to: token.end };
      spans.push(hide(token.start, token.start + 1, element));
      spans.push(hide(token.end - 1, token.end, element));
      continue;
    }

    if (token.kind !== 'link') {
      continue;
    }
    const link = parseInlineLink(line.slice(token.start, token.end));
    if (link === null) {
      continue;
    }
    const element: Range = { from: token.start, to: token.end };
    const action = classifyLink(link.target);

    /*
     * An attachment is drawn as the attachment, which is what the reading
     * surface does with the same link (`F-CI-002`). The editor and the reader
     * looking at one file should not disagree about whether a screenshot is a
     * screenshot.
     */
    if (action?.kind === 'file' && mediaKindOf(action.path) !== null) {
      spans.push({
        kind: 'media',
        from: token.start,
        to: token.end,
        element,
        path: action.path,
        /*
         * The written description, or nothing: `parseInlineLink` falls back to
         * the target, and a UUID-shaped file name is not what the user called
         * the picture.
         */
        label: action.path === link.label ? null : link.label,
      });
      continue;
    }

    spans.push({
      kind: 'label',
      from: token.start,
      to: token.end,
      element,
      label: link.label,
      isExternal: action?.kind === 'external',
      reference: referenceOf(action, names, resolveName),
    });
  }

  /*
   * Checkboxes last, and as one span over the whole marker: a control replaces
   * `[ ]`. Org only reads one inside a list item, which is the tokenizer's rule
   * and not this module's (`ADR-0010`).
   */
  for (const token of tokens) {
    if (!token.kind.startsWith('checkbox')) {
      continue;
    }
    spans.push({
      kind: 'checkbox',
      from: token.start,
      to: token.end,
      element: wholeLine,
      state:
        token.kind === 'checkbox-done'
          ? 'done'
          : token.kind === 'checkbox-partial'
            ? 'partial'
            : 'empty',
    });
  }

  return spans.sort((a, b) => a.from - b.from || a.to - b.to);
};

/**
 * A run of lines live preview draws as one thing (`ADR-0047`).
 *
 * Blocks are the reason this module has more than one shape: a marker is a
 * character, but a table is a *range* of lines, and drawing it means replacing
 * all of them at once with a block widget. Its `element` is the whole range, so
 * the reveal rule is the same one everything else follows — put the caret
 * anywhere in the table and its source comes back.
 */
export type PreviewBlock =
  /** A table: rows that are drawn as a grid instead of as pipes. */
  | {
      readonly kind: 'table';
      /** The characters the block occupies, from the first line's start. */
      readonly from: number;
      /** The characters it occupies, to the last line's end. */
      readonly to: number;
      /** First line, zero-based. */
      readonly startLine: number;
      /** Last line, zero-based. */
      readonly endLine: number;
      /** What to draw while the caret is elsewhere. */
      readonly table: TableContent;
    }
  /**
   * A delimited block: `#+BEGIN_SRC … #+END_SRC` and its siblings.
   *
   * Its contents stay on screen — they are the code, or the quotation — so the
   * only thing live preview does here is fold the two marker lines away and put
   * the block's own name in their place (`ADR-0048`).
   */
  | {
      readonly kind: 'delimited';
      readonly from: number;
      readonly to: number;
      readonly startLine: number;
      readonly endLine: number;
      /** The name as written, upper-cased: `SRC`, `QUOTE`, `EXAMPLE`. */
      readonly name: string;
      /** What follows `BEGIN_SRC`, e.g. `python`. */
      readonly argument: string;
      /** Range of the `#+BEGIN_…` line, excluding its newline. */
      readonly startMarker: { readonly from: number; readonly to: number };
      /** Range of the `#+END_…` line, or `null` when nothing closed the block. */
      readonly endMarker: { readonly from: number; readonly to: number } | null;
    }
  /**
   * An `#+INCLUDE:` line (`F-OE-006` US5).
   *
   * One line, and it is **not** replaced: the directive is the user's own text
   * and it says where the passage came from, so live preview draws the passage
   * underneath it. `to` is the end of that line, which is where the block widget
   * is placed.
   */
  | {
      readonly kind: 'include';
      readonly from: number;
      readonly to: number;
      readonly startLine: number;
      readonly endLine: number;
      /** What the line asked for, as core read it. */
      readonly directive: IncludeDirective;
      /** The line as written, for a reader that has to say why it failed. */
      readonly written: string;
    };

/**
 * The blocks a document offers to live preview, with everything needed to draw
 * them.
 *
 * Rows, header and alignments are read here rather than in the widget, so the
 * editor and the reading surface answer "what is in this table" with the same
 * function (`tableContent`).
 *
 * @param content - The whole document.
 * @returns The blocks, in document order.
 */
export const previewBlocks = (content: string): readonly PreviewBlock[] => {
  const lines = content.split('\n');

  /*
   * Where each line begins, read once. `documentBlocks` covers every line
   * exactly once and in order, so a block's start is the offset of its first
   * line and its end is the end of its last.
   */
  const offsets: number[] = [];
  let offset = 0;
  for (const line of lines) {
    offsets.push(offset);
    offset += line.length + 1;
  }

  const lineEnd = (index: number): number => (offsets[index] ?? 0) + (lines[index] ?? '').length;
  const blocks: PreviewBlock[] = [];

  /*
   * An `#+INCLUDE:` line first, because `documentBlocks` knows nothing about it:
   * it is one line, it replaces nothing, and the widget is placed at its end
   * (`F-OE-006` US5).
   */
  for (const [index, line] of lines.entries()) {
    const directive = readInclude(line);
    if (directive === null) {
      continue;
    }
    blocks.push({
      kind: 'include',
      from: offsets[index] ?? 0,
      to: lineEnd(index),
      startLine: index,
      endLine: index,
      directive,
      written: line,
    });
  }

  for (const block of documentBlocks(content)) {
    const range = {
      from: offsets[block.start] ?? 0,
      to: lineEnd(block.end),
      startLine: block.start,
      endLine: block.end,
    };

    if (block.kind === 'table') {
      blocks.push({ ...range, kind: 'table', table: tableContent(lines, block.start, block.end) });
      continue;
    }

    if (block.kind === 'block') {
      blocks.push({
        ...range,
        kind: 'delimited',
        name: block.name,
        argument: block.argument,
        startMarker: { from: range.from, to: lineEnd(block.start) },
        endMarker: block.closed ? { from: offsets[block.end] ?? 0, to: lineEnd(block.end) } : null,
      });
    }
  }

  return blocks;
};

/**
 * The spans the caret is not in, and which can therefore be left out.
 *
 * @param spans - Spans the line offers, from {@link previewSpans}.
 * @param selection - Ranges the caret and the selection cover, **measured the
 *   same way the spans are**: from the start of this line. A caret on another
 *   line is a negative range, which overlaps nothing, which is the answer.
 * @returns The spans to hide.
 */
export const hiddenSpans = (
  spans: readonly PreviewSpan[],
  selection: readonly Range[],
): readonly PreviewSpan[] =>
  spans.filter((span) => !selection.some((range) => overlaps(span.element, range)));

/**
 * The heading depth of a line, or `null` when it is not a heading.
 *
 * The level is drawn as type in live preview — that is what makes a heading
 * read as a heading once its stars are gone.
 *
 * @param line - A single line of Org text.
 * @param keywords - Keywords the document declared.
 * @returns Depth from 1, or `null`.
 */
export const headingLevelOf = (line: string, keywords?: TodoKeywordSet): number | null => {
  const facts = keywords === undefined ? analyzeHeading(line) : analyzeHeading(line, keywords);
  return facts.isHeading ? facts.level : null;
};
