import {
  analyzeHeading,
  drawnEndOf,
  documentBlocks,
  drawerProperties,
  headingPrefixLength,
  hiddenRangesOf,
  listItemOf,
  loneVideoEmbedOf,
  mediaKindOf,
  noteReference,
  parseInlineLink,
  readInclude,
  readDocumentMetadata,
  readValueSpans,
  tableContent,
  tokenizeOrgLine,
  type IncludeDirective,
  type DocumentMetadataEntry,
  type OrgCheckbox,
  type TableContent,
  type TodoKeywordSet,
  type VideoEmbed,
} from '@orgdown/orgdown-core';
import { classifyLink, type LinkAction } from '@/shared/lib/org/classify-link';
import { slugOfName, type ResolveNoteName } from '@/shared/lib/org/note-names';
import { planningValueOf } from '@/shared/lib/org/planning-value';
import { spokenStamp } from '@/shared/lib/date/spoken-stamp';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import { DUE_TONE_CLASSES } from '@/shared/components/due-tone-classes';
import { SPOKEN_TIMESTAMP_CLASSES } from '@/shared/components/org-token-classes';
import type { PropertyRow } from '@/shared/components/PropertyList';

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
    }
  /**
   * A value drawn as its shape instead of its spelling (`ADR-0257`).
   *
   * Off unless the workspace asks for it (`renderValues`), because a value is
   * information rather than punctuation, and the file's own spelling of it is
   * something a writer may want in front of them (`ADR-0044` §3). What may be
   * drawn this way is decided by `readValueSpans` in core, which refuses a
   * moment that says more than the moment — a repeater would have nowhere to go.
   *
   * The drawn form replaces the writing entirely, so the class travels with it:
   * a chip's border and a moment's tone are the ways two values of the same kind
   * are told apart once their spelling is gone.
   */
  | {
      readonly kind: 'value';
      readonly from: number;
      readonly to: number;
      readonly element: Range;
      /** What to draw in place of the written form. */
      readonly text: string;
      /** The class the drawn text carries. */
      readonly className: string;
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
 * @param drawValues - Whether this workspace draws Org's values as shapes
 *   (`ADR-0257`). Off by default: the writing surface shows the file, and the
 *   reader's view is something the user asks for.
 * @param today - Local day, `YYYY-MM-DD`, for the planning line that is said in
 *   words. Injectable so a test does not depend on the clock.
 * @returns Spans to consider hiding, in ascending order.
 */
export const previewSpans = (
  line: string,
  keywords?: TodoKeywordSet,
  names: ReadonlySet<string> = NO_NAMES,
  resolveName: ResolveNoteName = slugOfName,
  drawValues = false,
  today: string = toLocalDay(new Date()),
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
   * A planning line is the answer to "when", and the reading surface has said it
   * in words since `ADR-0058` — 「截止 9月21日」 rather than a keyword and two
   * stamps. Saying it the same way here is the whole point of the switch: the
   * person writing and the person reading are looking at the same sentence.
   *
   * It is the whole line, so the element is the line: putting the caret on it
   * brings `SCHEDULED:` back.
   */
  if (drawValues) {
    const planning = planningValueOf(line, today);
    if (planning !== null) {
      const sentence =
        planning.note === null
          ? planning.label
          : `${planning.label} · ${planning.note}`;
      return [
        {
          kind: 'value',
          from: 0,
          to: line.length,
          element: wholeLine,
          text:
            planning.repeater === null ? sentence : `${sentence} · 重复 ${planning.repeater}`,
          className: DUE_TONE_CLASSES[planning.tone],
        },
      ];
    }
  }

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
   * sits under its parent.
   *
   * The element is the marker itself, not the line (`ADR-0289`): a caret
   * anywhere on the line used to bring the raw `-` back, which meant a line
   * somebody was writing could not keep the shape it reads with. The marker
   * comes back where the marker is, and only there.
   */
  const item = listItemOf(line);
  if (item !== null && !item.ordered && item.marker.length > 0) {
    const from = item.indent.length;
    spans.push({
      kind: 'bullet',
      from,
      to: from + item.marker.length,
      element: { from, to: from + item.marker.length },
    });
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
   * The values, last and only when asked for (`ADR-0257`). Core answers which
   * characters are spelling — the brackets around `[#A]`, the colons around
   * `:tag:`, the whole of a stamp — and this decides only what to draw instead,
   * so the reading surface and the writing surface cannot disagree about what a
   * tag is called.
   */
  if (drawValues) {
    for (const value of readValueSpans(line, keywords)) {
      const element: Range = { from: value.start, to: drawnEndOf(value) };

      if (value.kind === 'timestamp') {
        if (value.stamp === null) {
          // A moment that would lose a repeater or a warning keeps its spelling.
          continue;
        }
        spans.push({
          kind: 'value',
          from: value.start,
          to: value.end,
          element,
          text: spokenStamp(value.stamp),
          className: SPOKEN_TIMESTAMP_CLASSES[line[value.start] === '<' ? 'active' : 'inactive'],
        });
        continue;
      }

      for (const range of hiddenRangesOf(value)) {
        spans.push(hide(range.start, range.end, element));
      }
    }
  }

  /*
   * Checkboxes last, and as one span over the whole marker: a control replaces
   * `[ ]`. Org only reads one inside a list item, which is the tokenizer's rule
   * and not this module's (`ADR-0010`).
   *
   * The element is the marker, so writing elsewhere on the line leaves the box
   * a box (`ADR-0289`). Clicking it still ticks it — the widget owns its own
   * clicks — and putting the caret on the marker itself brings `[ ]` back.
   */
  for (const token of tokens) {
    if (!token.kind.startsWith('checkbox')) {
      continue;
    }
    spans.push({
      kind: 'checkbox',
      from: token.start,
      to: token.end,
      element: { from: token.start, to: token.end },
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
    }
  /**
   * A property drawer, drawn as the metadata it is (`ADR-0257`).
   *
   * The reading surface has drawn one this way since `ADR-0057`: the
   * `:PROPERTIES:`/`:END:` wrapping goes and the pairs stay, because what a
   * document says about itself is the pairs. Only drawn when the workspace asks
   * for values as shapes, and only when there is a pair to show — an empty
   * drawer is punctuation and nothing else.
   */
  | {
      readonly kind: 'properties';
      readonly from: number;
      readonly to: number;
      readonly startLine: number;
      readonly endLine: number;
      /** The pairs, as `drawerProperties` read them. */
      readonly rows: readonly PropertyRow[];
    }
  /**
   * Document metadata or a drawer, folded to a quiet locator.
   *
   * The writing surface keeps the document's prose central. The locator is the
   * way back to the source and to the information margin, not a second copy of
   * the metadata itself.
   */
  | {
      readonly kind: 'information';
      readonly from: number;
      readonly to: number;
      readonly startLine: number;
      readonly endLine: number;
      readonly label: string;
      readonly closed: boolean;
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
 * @param drawValues - Whether the workspace draws Org's values as shapes
 *   (`ADR-0257`); a property drawer is one of them.
 * @param drawMetadata - Whether metadata and drawers become quiet locators
 *   instead of entering the writing column.
 * @returns The blocks, in document order.
 */
export const previewBlocks = (
  content: string,
  drawValues = false,
  drawMetadata = false,
): readonly PreviewBlock[] => {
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

  const metadata = drawMetadata ? readDocumentMetadata(content) : null;
  if (metadata !== null) {
    const preamble = metadata.preamble;
    if (preamble !== null) {
      const lastLine = preamble.endLine - 1;
      const hasUnclosedDrawer = metadata.entries.some(
        (entry) =>
          entry.kind === 'drawer' &&
          !entry.closed &&
          entry.startLine >= preamble.startLine &&
          entry.startLine < preamble.endLine,
      );
      blocks.push({
        kind: 'information',
        from: offsets[preamble.startLine] ?? 0,
        to: lineEnd(lastLine),
        startLine: preamble.startLine,
        endLine: lastLine,
        label:
          preamble.itemCount === 0
            ? `文档信息 · ${String(preamble.lineCount)} 行`
            : `文档信息 · ${String(preamble.itemCount)} 项 · ${String(preamble.lineCount)} 行`,
        closed: !hasUnclosedDrawer,
      });
    }

    type VisibleMetadataEntry = Exclude<DocumentMetadataEntry, { readonly kind: 'comment' }>;
    const bodyEntries = metadata.entries.filter(
      (entry): entry is VisibleMetadataEntry => {
        /*
         * A body comment belongs where it was written. A preamble comment is
         * already inside the single document-information locator above.
         */
        if (entry.kind === 'comment') {
          return false;
        }
        const startLine = entry.kind === 'keyword' ? entry.line : entry.startLine;
        return !(
          preamble !== null &&
          startLine >= preamble.startLine &&
          startLine < preamble.endLine
        );
      },
    );
    const entryGroups: VisibleMetadataEntry[][] = [];
    for (const entry of bodyEntries) {
      const startLine = entry.kind === 'keyword' ? entry.line : entry.startLine;
      const previousGroup = entryGroups[entryGroups.length - 1];
      const previous = previousGroup?.[previousGroup.length - 1];
      const previousEnd =
        previous === undefined
          ? -1
          : previous.kind === 'keyword'
            ? previous.line
            : previous.lastLine;
      const sameScope =
        previous !== undefined &&
        previous.scope.kind === entry.scope.kind &&
        (previous.scope.kind === 'document' ||
          (entry.scope.kind === 'heading' &&
            previous.scope.headingLine === entry.scope.headingLine));
      const onlyBlanksBetween =
        previous === undefined ||
        lines.slice(previousEnd + 1, startLine).every((line) => /^[ \t]*$/u.test(line));
      if (previousGroup !== undefined && sameScope && onlyBlanksBetween) {
        previousGroup.push(entry);
      } else {
        entryGroups.push([entry]);
      }
    }

    for (const group of entryGroups) {
      const first = group[0];
      const last = group[group.length - 1];
      if (first === undefined || last === undefined) {
        continue;
      }
      const startLine = first.kind === 'keyword' ? first.line : first.startLine;
      const endLine = last.kind === 'keyword' ? last.line : last.lastLine;
      if (group.length > 1) {
        const itemCount = group.reduce(
          (total, entry) =>
            total +
            (entry.kind === 'keyword'
              ? 1
              : entry.name.toUpperCase() === 'PROPERTIES'
                ? Math.max(1, entry.properties.length)
                : 1),
          0,
        );
        blocks.push({
          kind: 'information',
          from: offsets[startLine] ?? 0,
          to: lineEnd(endLine),
          startLine,
          endLine,
          label: `信息 · ${String(itemCount)} 项 · ${String(endLine - startLine + 1)} 行`,
          closed: group.every((entry) => entry.kind === 'keyword' || entry.closed),
        });
        continue;
      }

      const name = first.kind === 'drawer' ? first.name.toUpperCase() : '';
      const count =
        first.kind === 'keyword'
          ? 1
          : name === 'PROPERTIES'
            ? first.properties.length
            : Math.max(0, first.lastLine - first.startLine - 1);
      const label =
        first.kind === 'keyword'
          ? `信息 · ${first.key}`
          : name === 'PROPERTIES'
            ? `属性 · ${String(count)}`
            : name === 'LOGBOOK'
              ? `记录 · ${String(count)}`
              : `${first.name} · ${String(count)}`;
      blocks.push({
        kind: 'information',
        from: offsets[startLine] ?? 0,
        to: lineEnd(endLine),
        startLine,
        endLine,
        label,
        closed: first.kind === 'keyword' || first.closed,
      });
    }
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
      continue;
    }

    if (
      metadata === null &&
      drawValues &&
      block.kind === 'drawer' &&
      block.name.toUpperCase() === 'PROPERTIES'
    ) {
      const rows = drawerProperties(lines, { startLine: block.start, endLine: block.end }).map(
        (property) => ({ key: property.key, value: property.value }),
      );
      if (rows.length > 0) {
        blocks.push({ ...range, kind: 'properties', rows });
      }
    }
  }

  return blocks.sort((left, right) => left.from - right.from || left.to - right.to);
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
