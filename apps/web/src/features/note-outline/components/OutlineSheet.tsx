import Modal from '@/shared/components/Modal';
import SheetHeader from '@/shared/components/SheetHeader';
import type { OutlineEntry } from '../model/outline';
import NoteOutline from './NoteOutline';

interface OutlineSheetProps {
  /** Whether the directory is open. */
  readonly open: boolean;
  /** Puts the directory away. */
  readonly onClose: () => void;
  /** Sections to list, in document order. */
  readonly entries: readonly OutlineEntry[];
  /** Section the caret is in, by anchor. */
  readonly current: string | null;
  /** Follows an entry. */
  readonly onOpen: (anchor: string) => void;
}

/**
 * The document outline on a screen too narrow to keep the sidebar.
 *
 * The wide layout keeps the outline in the document's switchable right-hand
 * sidebar. On a narrow window the same tree opens as a sheet, with the same
 * current-section mark and no second list model.
 *
 * @param props - Component props.
 * @returns The rendered directory sheet.
 */
const OutlineSheet = ({
  open,
  onClose,
  entries,
  current,
  onOpen,
}: OutlineSheetProps) => (
  <Modal open={open} title="大纲" onClose={onClose}>
    <SheetHeader title="大纲" onClose={onClose} />
    <div className="max-h-[65vh] overflow-y-auto pr-1">
      <NoteOutline
        entries={entries}
        current={current}
        onOpen={(anchor) => {
          onOpen(anchor);
          onClose();
        }}
      />
    </div>
  </Modal>
);

export default OutlineSheet;
