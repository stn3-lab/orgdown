/**
 * Compatibility facade for the journal's virtual-document model.
 *
 * New code should import from `journal-virtual-document.ts`; the historical
 * names remain while the result-shaped journal renderer is migrated.
 */
export {
  appendJournalVirtualDocument as appendJournalStream,
  composeJournalVirtualDocument as composeJournalStream,
  journalEntriesInTimelineOrder,
  journalVirtualContents as journalStreamContents,
  journalVirtualDays,
  mapJournalVirtualChange as mapJournalStreamChange,
  prependJournalVirtualDocument as prependJournalStream,
  type JournalTimelineOrder,
  type JournalVirtualChangeRange as JournalStreamChangeRange,
  type JournalVirtualChangeResult as JournalStreamChangeResult,
  type JournalVirtualDay,
  type JournalVirtualDocument as JournalStreamDocument,
  type JournalVirtualSegment as JournalStreamSegment,
} from './journal-virtual-document';
