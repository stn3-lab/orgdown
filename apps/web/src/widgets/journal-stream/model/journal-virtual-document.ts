import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import {
  contentFromEntryDocument,
  entryAsDocument,
} from '@/widgets/journal-stream/model/entry-document';

/**
 * How the journal orders records before they become one editable document.
 *
 * `chronological` is the reading timeline: older records first, newest last.
 * `file` keeps the carrier order for result-shaped surfaces that need to show
 * exactly what a bucket contains.
 */
export type JournalTimelineOrder = 'chronological' | 'file';

/** One journal entry's place inside the one in-memory Org document. */
export interface JournalVirtualSegment {
  /** Entry and bucket that own this range. */
  readonly ref: JournalEntryRef;
  /** Local day of the record, derived from `:CREATED:`. */
  readonly day: string;
  /** Capture time in epoch milliseconds, or `null` when the source has none. */
  readonly occurredAt: number | null;
  /** Start of the rendered entry, including its heading prefix. */
  readonly from: number;
  /** End of the rendered entry, excluding the separator before the next one. */
  readonly to: number;
  /** Start of the editable content after the entry's heading prefix. */
  readonly contentFrom: number;
  /** End of the editable content. */
  readonly contentTo: number;
}

/** One contiguous day in reading order. */
export interface JournalVirtualDay {
  /** Local day, `YYYY-MM-DD`. */
  readonly day: string;
  /** First source position belonging to the day. */
  readonly from: number;
  /** Last source position belonging to the day. */
  readonly to: number;
  /** Records that occurred on this day, oldest first. */
  readonly segments: readonly JournalVirtualSegment[];
}

/** The one editor document and the file ranges it contains. */
export interface JournalVirtualDocument {
  readonly text: string;
  readonly segments: readonly JournalVirtualSegment[];
  readonly days: readonly JournalVirtualDay[];
}

/** A changed range in the coordinates CodeMirror reports. */
export interface JournalVirtualChangeRange {
  readonly fromA: number;
  readonly toA: number;
  readonly fromB: number;
  readonly toB: number;
}

/** The result of mapping one editor transaction back onto journal entries. */
export interface JournalVirtualChangeResult {
  readonly segments: readonly JournalVirtualSegment[];
  readonly days: readonly JournalVirtualDay[];
  readonly changed: readonly {
    readonly ref: JournalEntryRef;
    readonly content: string;
  }[];
}

/**
 * The one heading depth every journal entry receives in the virtual document.
 *
 * A bucket's storage heading is structural, not part of the writer's visual
 * hierarchy. Rendering the stored depth would make entries from daily and
 * weekly buckets start at different horizontal positions even though they are
 * peers in the journal.
 */
const JOURNAL_DISPLAY_HEADING_LEVEL = 1;

const dayOf = (ref: JournalEntryRef): string =>
  ref.entry.day === '' ? ref.bucket.id.slice(0, 10) : ref.entry.day;

const timeOf = (ref: JournalEntryRef): number | null => {
  const value = Date.parse(ref.entry.createdAt);
  return Number.isNaN(value) ? null : value;
};

/**
 * Puts entries into the journal's reading order.
 *
 * A bucket is a storage unit, not a day. Its file may contain records written
 * on later days, so ordering by bucket and then reversing the result is not a
 * timeline. The capture timestamp is the only fact that can place records from
 * several buckets in one chronological stream.
 *
 * @param entries - Entries as a carrier returned them.
 * @param order - Reading order to apply.
 * @returns Entries in display order.
 */
export const journalEntriesInTimelineOrder = (
  entries: readonly JournalEntryRef[],
  order: JournalTimelineOrder = 'chronological',
): readonly JournalEntryRef[] => {
  if (order === 'file') {
    return entries;
  }

  return entries
    .map((ref, index) => ({ ref, index, day: dayOf(ref), at: timeOf(ref) }))
    .sort((left, right) => {
      if (left.at !== null && right.at !== null && left.at !== right.at) {
        return left.at - right.at;
      }
      if (left.at === null && right.at !== null) {
        return -1;
      }
      if (left.at !== null && right.at === null) {
        return 1;
      }
      const dayOrder = left.day.localeCompare(right.day);
      return dayOrder === 0 ? left.index - right.index : dayOrder;
    })
    .map(({ ref }) => ref);
};

/**
 * Groups adjacent segments into the days shown by the timeline navigator.
 *
 * @param segments - Segments in reading order.
 * @returns One entry per contiguous day.
 */
export const journalVirtualDays = (
  segments: readonly JournalVirtualSegment[],
): readonly JournalVirtualDay[] => {
  const days: JournalVirtualDay[] = [];
  for (const segment of segments) {
    const current = days[days.length - 1];
    if (current === undefined || current.day !== segment.day) {
      days.push({
        day: segment.day,
        from: segment.from,
        to: segment.to,
        segments: [segment],
      });
    } else {
      days[days.length - 1] = {
        ...current,
        to: segment.to,
        segments: [...current.segments, segment],
      };
    }
  }
  return days;
};

/**
 * Finds the record containing one position in the composed document.
 *
 * Caret reporting runs on cursor movement, so this uses the fact that segments
 * are already sorted rather than scanning every record in a long journal.
 *
 * @param segments - Segments in document order.
 * @param position - Position in the composed text.
 * @returns The containing segment, including its boundaries, or `null`.
 */
export const journalSegmentAt = (
  segments: readonly JournalVirtualSegment[],
  position: number,
): JournalVirtualSegment | null => {
  let low = 0;
  let high = segments.length - 1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const segment = segments[middle];
    if (segment === undefined) {
      return null;
    }
    if (position < segment.from) {
      high = middle - 1;
    } else if (position > segment.to) {
      low = middle + 1;
    } else {
      return segment;
    }
  }
  return null;
};

/**
 * Joins entries into the document one CodeMirror view owns.
 *
 * The separator is presentation between logical records, not another parser
 * syntax. Keeping it in the document means authored blank lines and the
 * editor's native line model remain ordinary Org text.
 *
 * @param entries - Entries in display order.
 * @param order - Order to apply before composing.
 * @returns The combined text, each entry's range and the day index.
 */
export const composeJournalVirtualDocument = (
  entries: readonly JournalEntryRef[],
  order: JournalTimelineOrder = 'chronological',
): JournalVirtualDocument => {
  const ordered = journalEntriesInTimelineOrder(entries, order);
  const segments: JournalVirtualSegment[] = [];
  const parts: string[] = [];
  let offset = 0;

  for (const [index, ref] of ordered.entries()) {
    const text = entryAsDocument(
      ref.entry.content,
      JOURNAL_DISPLAY_HEADING_LEVEL,
    );
    const from = offset;
    const to = from + text.length;
    const headingWidth = JOURNAL_DISPLAY_HEADING_LEVEL + 1;
    segments.push({
      ref,
      day: dayOf(ref),
      occurredAt: timeOf(ref),
      from,
      to,
      contentFrom: Math.min(from + headingWidth, to),
      contentTo: to,
    });
    parts.push(text);
    offset = to;
    if (index < ordered.length - 1) {
      parts.push('\n\n');
      offset += 2;
    }
  }

  return {
    text: parts.join(''),
    segments,
    days: journalVirtualDays(segments),
  };
};

/**
 * Maps an old document position through one transaction's changed ranges.
 *
 * @param position - Position in the document before the transaction.
 * @param changes - Changed ranges reported by CodeMirror.
 * @param assoc - Which side to take when an insertion lands on the position.
 * @returns The position in the new document.
 */
const mapPosition = (
  position: number,
  changes: readonly JournalVirtualChangeRange[],
  assoc: -1 | 1,
): number => {
  let delta = 0;
  for (const change of changes) {
    const oldLength = change.toA - change.fromA;
    const newLength = change.toB - change.fromB;
    if (
      position < change.fromA ||
      (position === change.fromA && assoc < 0)
    ) {
      break;
    }
    if (
      position > change.toA ||
      (position === change.toA && assoc > 0)
    ) {
      delta += newLength - oldLength;
      continue;
    }
    return change.fromB + Math.max(0, position - change.fromA);
  }
  return position + delta;
};

/**
 * Whether a transaction range touches one segment.
 *
 * Boundary-only insertions belong to the segment on the side selected by the
 * mapped range. The explicit old-range overlap catches replacements that span
 * the separator between two entries.
 *
 * @param segment - Segment before the transaction.
 * @param change - One changed range.
 * @returns `true` when the segment needs a new file value.
 */
const touchesSegment = (
  segment: JournalVirtualSegment,
  change: JournalVirtualChangeRange,
): boolean => {
  if (change.fromA === change.toA) {
    return change.fromA >= segment.from && change.fromA <= segment.to;
  }
  return change.fromA < segment.to && change.toA > segment.from;
};

/**
 * Maps one transaction back onto the journal's file segments.
 *
 * This is the save boundary between one in-memory editor and many bucket
 * files. Only entries touched by the changed ranges are returned as dirty;
 * unrelated entries keep both their ranges and their file values.
 *
 * @param document - Segment map before the transaction.
 * @param readText - Reads a range from the document after the transaction.
 * @param changes - Changed ranges reported by the editor.
 * @returns Updated ranges and the entries whose file content changed.
 */
export const mapJournalVirtualChange = (
  document: JournalVirtualDocument,
  readText: (from: number, to: number) => string,
  changes: readonly JournalVirtualChangeRange[],
): JournalVirtualChangeResult => {
  const touched = new Set<string>();
  for (const segment of document.segments) {
    if (changes.some((change) => touchesSegment(segment, change))) {
      touched.add(segment.ref.entry.id);
    }
  }

  const segments = document.segments.map(
    (segment): JournalVirtualSegment => {
      const from = mapPosition(segment.from, changes, -1);
      const to = mapPosition(segment.to, changes, 1);
      const headingWidth = segment.contentFrom - segment.from;
      return {
        ...segment,
        from,
        to,
        contentFrom: Math.min(from + headingWidth, to),
        contentTo: to,
      };
    },
  );

  const changed = segments
    .filter((segment) => touched.has(segment.ref.entry.id))
    .map((segment) => ({
      ref: segment.ref,
      content: contentFromEntryDocument(readText(segment.from, segment.to)),
    }));

  return { segments, days: journalVirtualDays(segments), changed };
};

/**
 * Reads every entry's current file value from the composed document.
 *
 * @param document - Current segment map.
 * @param readText - Reads a range from the current document.
 * @returns Entry values in display order.
 */
export const journalVirtualContents = (
  document: JournalVirtualDocument,
  readText: (from: number, to: number) => string,
): readonly { readonly ref: JournalEntryRef; readonly content: string }[] =>
  document.segments.map((segment) => ({
    ref: segment.ref,
    content: contentFromEntryDocument(readText(segment.from, segment.to)),
  }));

const shiftedDocument = (
  text: string,
  segments: readonly JournalVirtualSegment[],
): JournalVirtualDocument => ({
  text,
  segments,
  days: journalVirtualDays(segments),
});

const shiftSegment = (
  segment: JournalVirtualSegment,
  offset: number,
): JournalVirtualSegment => ({
  ...segment,
  from: segment.from + offset,
  to: segment.to + offset,
  contentFrom: segment.contentFrom + offset,
  contentTo: segment.contentTo + offset,
});

/**
 * Adds older entries above the current document while preserving its ranges.
 *
 * Structural prepends cannot be inferred from a boundary insertion alone: the
 * inserted text introduces new logical segments as well as shifting old ones.
 * This function applies both facts together so CodeMirror's scroll snapshot can
 * be mapped through one ordinary insertion.
 *
 * @param document - Current segment map.
 * @param value - Current complete text.
 * @param olderEntries - Entries to insert above the current stream.
 * @returns The new text and segment map.
 */
export const prependJournalVirtualDocument = (
  document: JournalVirtualDocument,
  value: string,
  olderEntries: readonly JournalEntryRef[],
): JournalVirtualDocument => {
  const older = composeJournalVirtualDocument(olderEntries);
  if (older.segments.length === 0) {
    return { ...document, text: value };
  }
  const prefix = `${older.text}\n\n`;
  return shiftedDocument(`${prefix}${value}`, [
    ...older.segments,
    ...document.segments.map((segment) => shiftSegment(segment, prefix.length)),
  ]);
};

/**
 * Adds newer entries below the current document while preserving its ranges.
 *
 * @param document - Current segment map.
 * @param value - Current complete text.
 * @param newerEntries - Entries to append below the current stream.
 * @returns The new text and segment map.
 */
export const appendJournalVirtualDocument = (
  document: JournalVirtualDocument,
  value: string,
  newerEntries: readonly JournalEntryRef[],
): JournalVirtualDocument => {
  const newer = composeJournalVirtualDocument(newerEntries);
  if (newer.segments.length === 0) {
    return { ...document, text: value };
  }
  const prefix = value === '' ? '' : `${value}\n\n`;
  return shiftedDocument(`${prefix}${newer.text}`, [
    ...document.segments,
    ...newer.segments.map((segment) => shiftSegment(segment, prefix.length)),
  ]);
};
