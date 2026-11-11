/**
 * Public surface of `@orgdown/orgdown-core`.
 *
 * Everything exported here is a pure function over strings, so consumers can
 * use it without a DOM, a network, or a build step.
 */

export {
  analyzeHeading,
  headingPrefixLength,
  codeSpanContents,
  linkAtOffset,
  parseBareLink,
  parseInlineLink,
  tokenizeOrgLine,
  tokenizeHeadlineFragment,
  type OrgCheckbox,
  type OrgHeadingFacts,
  type OrgKeyword,
  type OrgLink,
  type OrgPriority,
  type OrgToken,
  type OrgTokenKind,
} from './org/inline.ts';

export {
  drawnEndOf,
  hiddenRangesOf,
  readValueSpans,
  type OrgValueKind,
  type OrgValueRange,
  type OrgValueSpan,
  type ReadValueSpansOptions,
} from './org/values.ts';

export { parseOrgDocument, type OrgDocument, type OrgHeading } from './org/document.ts';
export { isCoverLine, readDocumentCover, type DocumentCover } from './org/cover.ts';
export { picturesInText, type DocumentPicture } from './org/pictures.ts';
export {
  blockPanelOf,
  documentBlocks,
  isVerbatimBlock,
  tableContent,
  type BlockPanel,
  type DocumentBlock,
  type TableContent,
} from './org/structure.ts';

export { readDocumentProperties } from './org/properties.ts';
export {
  documentPreambleEndLine,
  insertDocumentMetadata,
  readDocumentMetadata,
  setDocumentMetadataValue,
  type DocumentCommentMetadata,
  type DocumentDrawerMetadata,
  type DocumentKeywordMetadata,
  type DocumentMetadata,
  type DocumentMetadataEntry,
  type DocumentMetadataInsertion,
  type DocumentMetadataPreamble,
  type DocumentMetadataScope,
} from './org/document-metadata.ts';

export { findNamedBlock, namedBlocks, type NamedBlock } from './org/blocks.ts';

export { subtreeAt, type OrgSubtree } from './org/subtree.ts';

export {
  anchorOfTitle,
  documentAnchors,
  findHeadingByAnchor,
  headingAnchors,
  headingAnchorsFromIdentities,
  resolveAnchor,
  type DocumentAnchor,
  type HeadingAnchor,
  type HeadingIdentity,
} from './org/anchors.ts';

export {
  drawerNameOf,
  drawerProperties,
  findDrawers,
  isDrawerEnd,
  parseDrawerProperty,
  type DrawerProperty,
  type OrgDrawer,
} from './org/drawers.ts';

export {
  findPhraseOccurrences,
  linkPhraseAt,
  type PhraseAt,
  type PhraseOccurrence,
} from './org/mentions.ts';

export {
  INDENT_UNIT,
  CHECKBOX_LINE_PATTERN,
  continueList,
  listItemOf,
  type OrgListItem,
  appendBlock,
  copyRange,
  cutRange,
  indentLines,
  insertBlockAt,
  isCheckboxLine,
  moveLines,
  moveRange,
  outdentLines,
  setCheckboxStateOnLine,
  toggleCheckboxOnLine,
  type ContinuedLine,
  type CutRange,
  type LineRange,
  type MovedRange,
} from './org/edit.ts';

export {
  blockRangeAround,
  blockRangeAt,
  blockStartLines,
  dropIndex,
  dropSlot,
} from './org/block-range.ts';

export { loneVideoEmbedOf, videoEmbedOf, type VideoEmbed } from './org/embeds.ts';

export {
  INCLUDE_DEPTH_LIMIT,
  includeBodyOf,
  inducedIncludeLevel,
  isWorkspaceIncludePath,
  readInclude,
  resolveInclude,
  resolveIncludes,
  splitDocument,
  type DocumentPart,
  type DocumentSlice,
  type IncludedPart,
  type IncludeDirective,
  type IncludeReader,
  type IncludeResolution,
  type IncludeResolutionOptions,
  type TextPart,
} from './org/include.ts';

export {
  extractTasks,
  parsePlanningLine,
  setTaskState,
  toggleTaskKeyword,
  type OrgTask,
  type TaskKind,
  type TaskState,
  type TaskPlanning,
  type TaskPlanningLine,
} from './org/tasks.ts';

export {
  clockIn,
  clockOut,
  closeClockAt,
  discardClock,
  splitClockInterval,
  formatClockDuration,
  formatClockStamp,
  parseClockStamp,
  readClockIntervals,
  readWrittenDuration,
  runningClockOf,
  taskClockIntervals,
  taskClockMinutes,
  taskClockRange,
  subtreeClockMinutes,
  writeClockInterval,
  type ClockRange,
  type OrgClockInterval,
} from './org/clock.ts';

export {
  clockedTasks,
  type ClockReportRange,
  type ClockedTask,
} from './org/clock-report.ts';

export {
  formatStamp,
  readStamps,
  readTimedStamps,
  rewriteStamp,
  type OrgStamp,
} from './org/stamps.ts';

export {
  formatPlanningStamp,
  IS_PLANNING_LINE,
  planningDatesOf,
  planningOwner,
  planningOwnership,
  planningTargets,
  setPlanningDate,
  setPlanningEntry,
  type PlanningKind,
} from './org/planning.ts';

export {
  DEFAULT_TODO_KEYWORDS,
  formatTodoKeywords,
  isParkedKeyword,
  isTodoKeywordSet,
  keywordForState,
  keywordNameOf,
  keywordState,
  parkedKeywords,
  readTodoKeywords,
  setTodoKeywords,
  stateOfKeyword,
  type TodoKeywordSet,
} from './org/keywords.ts';

export {
  appendHeadlineTag,
  extractTagTokens,
  extractTags,
  normaliseTag,
  tagNameFrom,
  MAX_TAG_NAME_LENGTH,
  renameTagsIn,
  type OrgTagToken,
  type TagExtractionOptions,
} from './org/tags.ts';

export { advanceDay, nextOccurrence, rescheduleTask } from './org/repeat.ts';

export {
  documentId,
  extractReferences,
  extractReferencesInText,
  journalReference,
  lineOfOffset,
  lineTextOf,
  namedBlockNames,
  noteNameOfTarget,
  noteReference,
  resolveNoteSlug,
  referenceOccurrences,
  referencesInText,
  parseReference,
  parseDocumentId,
  type ParsedReference,
  type ReferenceKind,
  type NoteIdentity,
} from './org/links.ts';

export {
  NOTE_DIRECTORY,
  NOTE_EXTENSION,
  noteAssetsPath,
  noteBundleDayOfId,
  noteBundleId,
  noteBundlePath,
  notePath,
  noteReferencesPath,
  noteSlug,
  parseNotePath,
  unreadableNoteFiles,
  uniqueNotePath,
} from './notes/paths.ts';

export { noteCatalog, type NoteCatalog, type NoteRoot } from './notes/adoption.ts';

export {
  NOTE_STATUSES,
  parseNoteFile,
  readNoteAudience,
  readNoteAliases,
  readNoteOutput,
  readNoteReview,
  readNoteOutputBy,
  readNoteStatus,
  readNoteSubtitle,
  replaceNoteBody,
  rescheduleNoteTask,
  serializeNote,
  setNoteAudience,
  setNoteAliases,
  setNoteOutput,
  setNoteOutputBy,
  setNoteStatus,
  setNoteTaskState,
  setNoteMetadata,
  setNoteTitle,
  toggleNoteCheckboxOnLine,
  toggleNoteTaskKeyword,
  type Note,
  type NoteStatus,
} from './notes/file.ts';

export {
  applyEdit,
  applyStep,
  createUndoStack,
  DEFAULT_UNDO_LIMIT,
  type EditCarrier,
  type UndoableEdit,
  type UndoStack,
  type UndoStackOptions,
  type UndoStep,
} from './edit/undo-stack.ts';

export {
  DEFAULT_JOURNAL_GRANULARITY,
  JOURNAL_DIRECTORY,
  compareJournalBucketsDescending,
  isJournalGranularity,
  parseJournalBucketPath,
  resolveJournalBucket,
  toJournalBucketsDescending,
  unreadableJournalFiles,
  type JournalBucket,
  type JournalGranularity,
} from './journal/paths.ts';

export { isReportablePath } from './workspace/unreadable.ts';

export { OWN_DIRECTORY, isFingerprintSubject } from './workspace/fingerprint.ts';

export { foldForMatch } from './text/fold.ts';

export {
  appendJournalEntry,
  bucketForEntry,
  createJournalEntry,
  localDayOf,
  moveJournalEntry,
  readJournalEntries,
  removeJournalEntry,
  setJournalEntryPlanning,
  updateJournalEntry,
  type CreateJournalEntryOptions,
  type JournalEntry,
  type JournalEntryDraft,
} from './journal/file.ts';

export {
  DEFAULT_CAPTURE_SHORTCUTS,
  SETTINGS_FILE,
  isCaptureShortcut,
  readActivityCapture,
  readContextCapture,
  readCaptureShortcuts,
  readJournalGranularity,
  readTranscriberChoice,
  transcriberArgs,
  type CaptureMode,
  type CaptureShortcuts,
  type TranscriberChoice,
} from './workspace/settings.ts';

export { CLIP_TOKEN_FILE } from './workspace/clip.ts';

export {
  ACTIVITY_DIRECTORY,
  ACTIVITY_FILE_SUFFIX,
  ACTIVITY_HEARTBEAT_MS,
  ACTIVITY_IDLE_SECONDS,
  ACTIVITY_KEEP_DAYS,
  ACTIVITY_MAX_GAP_MINUTES,
  ACTIVITY_MIN_MINUTES,
  activityDayOf,
  activityDaysToPrune,
  activityFileOf,
  activitySampleLine,
  parseActivitySample,
  recordedSegments,
  shouldRecordSample,
  type ActivitySample,
  type ActivitySegment,
  type RecordedSegmentOptions,
} from './workspace/activity.ts';

export {
  TEMPLATE_DIRECTORY,
  expandTemplate,
  readTemplateBlanks,
  templateNameFromPath,
  templateNameOf,
  templatePath,
  type TemplateBlank,
} from './workspace/templates.ts';

export {
  footnoteReferencesIn,
  footnotePattern,
  parseFootnoteDefinition,
  type FootnoteDefinition,
  type FootnoteReference,
} from './org/footnotes.ts';

export {
  alignTable,
  displayWidth,
  isTableRule,
  markdownTableRow,
  markdownTableRule,
  tableCells,
  tableRule,
  type ColumnAlignment,
  type AlignedTable,
  type TablePosition,
} from './org/tables.ts';

export {
  ATTACHMENTS_DIRECTORY,
  attachmentLink,
  attachmentPath,
  attachmentPathsIn,
  mediaKindOf,
  type MediaKind,
} from './journal/attachments.ts';

export {
  SNAPSHOT_DIRECTORY,
  SNAPSHOT_LIMIT,
  formatVersionMark,
  isSnapshotSubject,
  parseVersionMark,
  snapshotDirectory,
  snapshotOfMark,
  snapshotPath,
  snapshotsToPrune,
  snapshotStamp,
  snapshotTimes,
  versionMarkOf,
  versionMarkPath,
  type VersionMark,
} from './history/snapshots.ts';
