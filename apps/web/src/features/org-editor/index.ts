export { collectTokenRanges, type TokenRange } from './model/highlight';
export { orgDecorations, orgEditorExtensions, type OrgEditorCallbacks } from './model/editor-extensions';
export {
  default as OrgEditor,
  type OrgCaretContext,
  type OrgDocumentChange,
  type OrgDocumentChangeRange,
  type OrgEditorHandle,
} from './ui/OrgEditor';
export type {
  OrgEditorSnapshot,
  OrgSnapshotHeading,
} from './model/org-snapshot';
export type { DocumentInformationSource } from './model/widget-host';
