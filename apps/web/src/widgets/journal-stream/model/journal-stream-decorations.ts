import {
  Facet,
  Prec,
  RangeSet,
  StateField,
  StateEffect,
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
  formatJournalDayLabel,
  formatJournalDay,
  formatTimeOfDay,
} from '@/shared/lib/date/format-captured-at';
import type {
  JournalVirtualSegment,
} from './journal-virtual-document';

/** Replaces the source identities without reconfiguring the editor. */
export const setJournalSegments = StateEffect.define<
  readonly JournalVirtualSegment[]
>();

/** Replaces the entry whose source lines are highlighted. */
export const setJournalHighlight = StateEffect.define<string | null>();

/** Replaces the local day used by relative labels such as `今天`. */
export const setJournalTodayDay = StateEffect.define<string>();

const initialJournalSegments = Facet.define<
  readonly JournalVirtualSegment[],
  readonly JournalVirtualSegment[]
>({
  combine: (values) => values[0] ?? [],
});

const initialJournalHighlight = Facet.define<string | null, string | null>({
  combine: (values) => values[0] ?? null,
});

const initialJournalTodayDay = Facet.define<string, string>({
  combine: (values) => values[0] ?? '',
});

const mapSegment = (
  segment: JournalVirtualSegment,
  transaction: Transaction,
): JournalVirtualSegment => {
  const from = transaction.changes.mapPos(segment.from, -1);
  const to = transaction.changes.mapPos(segment.to, 1);
  return {
    ...segment,
    from,
    to,
  };
};

/**
 * Source identities that follow edits without rebuilding the editor.
 *
 * The mapping layer publishes structural snapshots only when entries are
 * inserted, removed or reordered. During ordinary typing the field maps source
 * positions through CodeMirror transactions; structural updates replace it
 * with one effect, so the editor's state field and extensions stay stable.
 */
const journalSegmentsField = StateField.define<
  readonly JournalVirtualSegment[]
>({
  create: (state) => state.facet(initialJournalSegments),
  update: (segments, transaction) => {
    let next = transaction.docChanged
      ? segments.map((segment) => mapSegment(segment, transaction))
      : segments;
    for (const effect of transaction.effects) {
      if (effect.is(setJournalSegments)) {
        next = effect.value;
      }
    }
    return next;
  },
});

const journalHighlightField = StateField.define<string | null>({
  create: (state) => state.facet(initialJournalHighlight),
  update: (highlighted, transaction) => {
    let next = highlighted;
    for (const effect of transaction.effects) {
      if (effect.is(setJournalHighlight)) {
        next = effect.value;
      }
    }
    return next;
  },
});

const journalTodayDayField = StateField.define<string>({
  create: (state) => state.facet(initialJournalTodayDay),
  update: (todayDay, transaction) => {
    let next = todayDay;
    for (const effect of transaction.effects) {
      if (effect.is(setJournalTodayDay)) {
        next = effect.value;
      }
    }
    return next;
  },
});

/** One date/time marker in the editor's source gutter. */
class JournalRulerMarker extends GutterMarker {
  private readonly segment: JournalVirtualSegment;
  private readonly startsDay: boolean;
  private readonly todayDay: string;

  /**
   * @param segment - Entry represented by this marker.
   * @param startsDay - Whether this is the first entry of a day.
   * @param todayDay - Local day the reader is in, for the shared date label.
   */
  constructor(
    segment: JournalVirtualSegment,
    startsDay: boolean,
    todayDay: string,
  ) {
    super();
    this.segment = segment;
    this.startsDay = startsDay;
    this.todayDay = todayDay;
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
      other.startsDay === this.startsDay &&
      other.todayDay === this.todayDay
    );
  }

  /**
   * @returns The date and clock shown beside the entry's first line.
   */
  override toDOM(): HTMLElement {
    const root = document.createElement('span');
    root.className = 'cm-journal-ruler-entry';
    root.dataset.journalEntryRuler = this.segment.ref.entry.id;
    root.dataset.journalRulerStartsDay = this.startsDay ? 'true' : 'false';

    const day = document.createElement('span');
    day.className = 'cm-journal-ruler-day';
    day.textContent = this.startsDay
      ? formatJournalDayLabel(this.segment.day, this.todayDay)
      : '';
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
    display: 'block',
    width: '100%',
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
  '.cm-journal-ruler-day': {
    left: '0',
    lineHeight: '1.25rem',
    textAlign: 'left',
    whiteSpace: 'nowrap',
  },
  '.cm-journal-ruler-time': {
    lineHeight: '1.25rem',
    textAlign: 'left',
  },
  /*
   * At a day boundary the date owns the prose baseline and the clock becomes
   * the annotation below it. On later entries of the same day only the clock is
   * drawn, so it returns to the prose line.
   */
  '.cm-journal-ruler-entry[data-journal-ruler-starts-day="true"] .cm-journal-ruler-time': {
    position: 'absolute',
    top: 'calc(100% + 0.1rem)',
    left: '0',
    lineHeight: '1rem',
    whiteSpace: 'nowrap',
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
 * @param segments - Initial segment map.
 * @param highlightedEntryId - Entry highlighted on mount.
 * @param todayDay - Local day the reader is in, for the shared date label.
 * @returns CodeMirror extension marking each entry's first source line.
 */
export const journalStreamDecorations = (
  segments: readonly JournalVirtualSegment[],
  highlightedEntryId?: string | null,
  todayDay = '',
): readonly Extension[] => {
  const lineMarks = EditorView.decorations.compute(
    [journalSegmentsField, journalHighlightField],
    (state) =>
      {
        const parts = [];
        const highlighted = state.field(journalHighlightField);
        for (const segment of state.field(journalSegmentsField)) {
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
                  ...(segment.ref.entry.id === highlighted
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
      const current = view.state.field(journalSegmentsField);
      const todayDay = view.state.field(journalTodayDayField);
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
            todayDay,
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
  return [
    initialJournalSegments.of(segments),
    initialJournalHighlight.of(highlightedEntryId ?? null),
    initialJournalTodayDay.of(todayDay),
    journalSegmentsField,
    journalHighlightField,
    journalTodayDayField,
    lineMarks,
    Prec.highest(ruler),
    journalRulerTheme,
  ];
};
