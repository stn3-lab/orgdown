export { default as DocumentTabs } from './components/DocumentTabs';
export { useTabLanding } from './hooks/use-tab-landing';
export { OpenDocumentsProvider } from './store/OpenDocumentsProvider';
export {
  OpenDocumentsContext,
  useOpenDocuments,
  type OpenDocumentsHost,
} from './store/open-documents-context';
export {
  closeAllDocuments,
  closeDocument,
  closeOtherDocuments,
  MAX_PINNED_NOTES,
  MAX_OPEN_TABS,
  MAX_RECENTLY_CLOSED,
  moveTab,
  nudgeDrop,
  NO_OPEN_DOCUMENTS,
  openDocument,
  forgetClosed,
  pinNote,
  rememberClosed,
  renamePinned,
  renameTab,
  resumePath,
  START_PATH,
  stepDocument,
  tabOrder,
  unpinNote,
  type OpenDocuments,
  type OpenTab,
  type TabDrop,
  type TabPlacement,
} from './model/open-documents';
