import {
  Prec,
  RangeSet,
  StateField,
  type Extension,
  type Range,
  type Transaction,
} from '@codemirror/state';
import {
  Decoration,
  EditorView,
  GutterMarker,
  gutter,
} from '@codemirror/view';
import {
  formatCompactDay,
  formatJournalDay,
  formatTimeOfDay,
} from '@/shared/lib/date/format-captured-at';
import type {
  JournalVirtualDocument,
  JournalVirtualSegment,
} from './journal-virtual-document';

const mapSegment = (
  segment: JournalVirtualSegment,
  transaction: Transaction,
): JournalVirtualSegment => {
  const from = transaction.changes.mapPos(segment.from, -1);
  const to = transaction.changes.mapPos(segment.to, 1);
  const headingWidth = segment.contentFrom - segment.from;
  return {
    ...segment,
    from,
    to,
    contentFrom: Math.min(from + headingWidth, to),
    contentTo: to,
  };
};

/**
 * Source identities that follow edits without rebuilding the editor.
 *
 * The mapping layer publishes structural snapshots only when entries are
 * inserted, removed or reordered. During ordinary typing, this field maps the
 * same segment positions through CodeMirror transactions so the gutter and
 * line attributes never drift away from the text they describe.
 *
 * @param document - Initial segment map.
 * @returns The mapped segment field.
 */
const journalSegmentsField = (document: JournalVirtualDocument) =>
  StateField.define<readonly JournalVirtualSegment[]>({
    create: () => document.segments,
    update: (segments, transaction) =>
      transaction.docChanged
        ? segments.map((segment) => mapSegment(segment, transaction))
        : segments,
  });

/** One date/time marker in the editor's source gutter. */
class JournalRulerMarker extends GutterMarker {
  private readonly segment: JournalVirtualSegment;
  private readonly startsDay: boolean;

  /**
   * @param segment - Entry represented by this marker.
   * @param startsDay - Whether this is the first entry of a day.
   */
  constructor(
    segment: JournalVirtualSegment,
    startsDay: boolean,
  ) {
    super();
    this.segment = segment;
    this.startsDay = startsDay;
  }

  /**
   * @param other - Marker to compare with.
   * @returns Whether the visible marker can be reused.
   */
  override eq(other: GutterMarker): boolean {
    return (
      other instanceof JournalRulerMarker &&
      other.segment.ref.entry.id === this.segment.ref.entry.id &&
      other.segment.day === this.segment.day &&
      other.segment.ref.entry.createdAt === this.segment.ref.entry.createdAt &&
      other.startsDay === this.startsDay
    );
  }

  /**
   * @returns The date and clock shown beside the entry's first line.
   */
  override toDOM(): HTMLElement {
    const root = document.createElement('span');
    root.className = 'cm-journal-ruler-entry';
    root.dataset.journalEntryRuler = this.segment.ref.entry.id;

    const day = document.createElement('span');
    day.className = 'cm-journal-ruler-day';
    day.textContent = this.startsDay ? formatCompactDay(this.segment.day) : '';
    day.title = formatJournalDay(this.segment.day);
    root.append(day);

    const time = document.createElement('time');
    time.className = 'cm-journal-ruler-time';
    time.dateTime = this.segment.ref.entry.createdAt;
    time.textContent = formatTimeOfDay(this.segment.ref.entry.createdAt);
    root.append(time);

    return root;
  }
}

/**
 * The source gutter for one virtual journal document.
 *
 * It is intentionally a CodeMirror gutter rather than a second scroll surface
 * or a block widget. Date and clock labels therefore travel with the source
 * line they describe, while CodeMirror remains the only owner of scrolling for
 * the continuous writing surface.
 */
const journalRulerTheme = EditorView.theme({
  '.cm-journalRuler': {
    width: 'var(--journal-ruler-width, 3.5rem)',
  },
  '.cm-journalRuler .cm-gutterElement': {
    padding: '0 0.2rem 0 0',
  },
  '.cm-journal-ruler-entry': {
    position: 'relative',
    display: 'flex',
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-start',
    height: '1.25rem',
    marginTop:
      'calc(var(--org-gutter-padding-top, 0.08em) + (var(--org-gutter-line-height, var(--text-content--line-height)) - 1.25rem) * 0.5)',
    color: 'var(--app-text-secondary)',
    whiteSpace: 'nowrap',
  },
  '.cm-journal-ruler-day, .cm-journal-ruler-time': {
    overflow: 'visible',
    fontFamily: 'var(--app-font-mono)',
    fontSize: '10.5px',
    fontVariantNumeric: 'tabular-nums',
  },
  /*
   * The date is annotation above the clock, not another source row. Keeping it
   * absolutely positioned means it cannot change the measured height of the
   * entry line or move the clock away from the prose baseline.
   */
  '.cm-journal-ruler-day': {
    position: 'absolute',
    left: '0',
    bottom: 'calc(100% + 0.1rem)',
    lineHeight: '1rem',
    textAlign: 'left',
  },
  '.cm-journal-ruler-time': {
    lineHeight: '1.25rem',
    textAlign: 'left',
  },
});

/**
 * Builds source-line identity over the virtual document.
 *
 * Navigation must not insert block widgets into the document. A block widget at
 * an entry boundary changes the height CodeMirror estimates for a line, and a
 * pointer click can then resolve against a different line than the one the
 * browser visibly hit. The journal therefore uses mapped line attributes and a
 * native gutter; both move with the single editor's own height map.
 *
 * @param document - Segment map for the current entries.
 * @returns CodeMirror extension marking each entry's first source line.
 */
export const journalStreamDecorations = (
  document: JournalVirtualDocument,
  highlightedEntryId?: string | null,
): readonly Extension[] => {
  const segments = journalSegmentsField(document);
  const lineMarks = EditorView.decorations.compute(
    [segments],
    (state) =>
      {
        const parts = [];
        for (const segment of state.field(segments)) {
          let position = segment.from;
          while (position <= segment.to) {
            const line = state.doc.lineAt(position);
            parts.push(
              Decoration.line({
                attributes: {
                  'data-entry-id': segment.ref.entry.id,
                  'data-journal-entry': '',
                  'data-journal-entry-id': segment.ref.entry.id,
                  'data-entry-surface': 'stream',
                  class:
                    line.from === segment.from
                      ? 'cm-journal-entry-start'
                      : 'cm-journal-entry-line',
                  ...(segment.ref.entry.id === highlightedEntryId
                    ? { 'data-highlighted': 'true' }
                    : {}),
                },
              }).range(line.from),
            );
            if (line.to >= segment.to || line.to >= state.doc.length) {
              break;
            }
            position = line.to + 1;
          }
        }
        return Decoration.set(parts, true);
      },
  );

  const ruler = gutter({
    class: 'cm-journalRuler',
    markers: (view) => {
      const current = view.state.field(segments);
      const marks: Range<GutterMarker>[] = [];
      const seen = new Set<number>();
      current.forEach((segment, index) => {
        const from = view.state.doc.lineAt(
          Math.min(segment.from, view.state.doc.length),
        ).from;
        if (seen.has(from)) {
          return;
        }
        seen.add(from);
        marks.push(
          new JournalRulerMarker(
            segment,
            index === 0 || current[index - 1]?.day !== segment.day,
          ).range(from),
        );
      });
      return RangeSet.of(marks, true);
    },
  });

  /*
   * CodeMirror orders gutters by extension precedence. The clock belongs
   * outside the fold control, so it gets the highest precedence and therefore
   * becomes the first gutter from the left.
   */
  return [segments, lineMarks, Prec.highest(ruler), journalRulerTheme];
};
