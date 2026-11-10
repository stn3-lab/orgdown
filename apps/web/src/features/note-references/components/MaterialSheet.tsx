import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { documentHref } from '@/shared/lib/org/document-href';
import Modal from '@/shared/components/Modal';
import SheetHeader from '@/shared/components/SheetHeader';
import { groupMaterialsByParagraph, paragraphIndex } from '../model/material-groups';
import {
  isFootnoteMaterial,
  type NoteMaterial,
} from '../model/note-material';
import MaterialGroup from './MaterialGroup';

const EMPTY_PARAGRAPHS = paragraphIndex('');

interface MaterialSheetProps {
  /** Whether the sheet is open. */
  readonly open: boolean;
  /** Puts the sheet away. */
  readonly onClose: () => void;
  /** What the note points at. */
  readonly references: readonly NoteMaterial[];
  /** The note's current text, for paragraph grouping. */
  readonly text: string;
  /** How many lines the current text has. */
  readonly lineCount: number;
  /** Zero-based line holding the caret, so the sheet marks the same paragraph. */
  readonly activeLine: number;
  /** Whether the index describes the last saved version. */
  readonly stale?: boolean;
  /** Brings the paragraph that quotes a material into view. */
  readonly onReveal: (line: number) => void;
}

/**
 * The material margin on a screen too narrow to hold a third column.
 *
 * The phone does not invent a second material model: it groups the same cards
 * by the same paragraph and keeps the same source links. Choosing a card closes
 * the sheet and brings its paragraph into view.
 *
 * @param props - Component props.
 * @returns The rendered sheet, or `null` while it has nothing to show.
 */
const MaterialSheet = ({
  open,
  onClose,
  references,
  text,
  lineCount,
  activeLine,
  stale = false,
  onReveal,
}: MaterialSheetProps) => {
  const grouped = useMemo(
    () =>
      open
        ? groupMaterialsByParagraph(references, text, lineCount)
        : { groups: [], unanchored: [], paragraphs: EMPTY_PARAGRAPHS },
    [lineCount, open, references, text],
  );
  const activeParagraph = useMemo(
    () => (open ? (grouped.paragraphs.at(activeLine)?.number ?? null) : null),
    [activeLine, grouped.paragraphs, open],
  );

  if (references.length === 0) {
    return null;
  }

  let ordinal = 1;
  const groups = grouped.groups.map((group) => {
    const firstOrdinal = ordinal;
    ordinal += group.items.length;
    return { group, firstOrdinal };
  });

  return (
    <Modal open={open} title="材料" onClose={onClose}>
      <SheetHeader title="材料" onClose={onClose}>
        <p className="mr-1 text-caption tabular-nums text-text-disabled">
          {grouped.groups.reduce((sum, group) => sum + group.items.length, 0)} 份已锚定
          {grouped.unanchored.length > 0
            ? ` · ${String(grouped.unanchored.length)} 未锚定`
            : ''}
        </p>
      </SheetHeader>
      <div data-material-sheet className="max-h-[65vh] overflow-y-auto pr-1">
        <div className="flex flex-col gap-5">
          {groups.map(({ group, firstOrdinal }) => (
            <MaterialGroup
              key={group.key}
              paragraph={group.paragraph}
              line={group.line}
              items={group.items}
              firstOrdinal={firstOrdinal}
              stale={stale}
              active={group.paragraph === activeParagraph}
              onReveal={(line) => {
                onReveal(line);
                onClose();
              }}
            />
          ))}
        </div>

        {grouped.unanchored.length > 0 && (
          <section className="mt-5 border-t border-border-subtle pt-3">
            <h3 className="text-caption font-medium text-text-secondary">
              位置未知 {grouped.unanchored.length} 条
            </h3>
            <ul className="mt-1.5 flex flex-col gap-1">
              {grouped.unanchored.map((item) => (
                <li key={`${item.kind}:${item.id}`}>
                  {isFootnoteMaterial(item) ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (item.line !== null) {
                          onReveal(item.line);
                          onClose();
                        }
                      }}
                      className="block w-full truncate rounded-control px-2 py-1.5 text-left text-small text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
                    >
                      {item.label}
                    </button>
                  ) : (
                    <Link
                      to={documentHref(item.kind, item.id)}
                      className="block truncate rounded-control px-2 py-1.5 text-small text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
                    >
                      {item.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Modal>
  );
};

export default MaterialSheet;
