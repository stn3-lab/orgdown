import { useEffect, useState } from 'react';
import Modal from '@/shared/components/Modal';
import { diffSegments, type DiffSegment } from '@/shared/lib/text/line-diff';
import { formatCapturedAt } from '@/shared/lib/date/format-captured-at';
import type { NoteSnapshot } from '../hooks/use-note-snapshots';

interface NoteHistoryDialogProps {
  /** Whether the dialog is visible. */
  readonly open: boolean;
  /** Versions of the note, newest first; `null` while they are being read. */
  readonly snapshots: readonly NoteSnapshot[] | null;
  /** The note as it stands. */
  readonly current: string;
  /** Puts a version back, through the same write a manual edit takes. */
  readonly onRestore: (body: string) => void;
  /**
   * Names the version the note is in right now (`US-OE-012.1`).
   *
   * @param mark - The name, and the description when there is one.
   * @returns Whether the version was kept.
   */
  readonly onCreate: (mark: { name: string; description: string }) => Promise<boolean>;
  /** Dismisses the dialog. */
  readonly onClose: () => void;
}

/** How many changes a preview shows before it says how many are left. */
const PREVIEW_CHANGES = 20;

/**
 * Shows what a note used to be, and what would change by going back
 * (`F-OE-012`).
 *
 * A list of timestamps is not enough to choose from: "01:15" says when, not
 * what, and the whole reason to look is to find a paragraph that was better
 * before. So a version is shown against the note as it is now, in the same
 * pieces the agent review uses — one thing to look at a time.
 *
 * Restoring goes through the ordinary write, so it lands in the workspace's
 * undo history: a version put back by mistake is one Cmd+Z away (`F-OE-016`).
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const NoteHistoryDialog = ({
  open,
  snapshots,
  current,
  onRestore,
  onCreate,
  onClose,
}: NoteHistoryDialogProps) => {
  const [selected, setSelected] = useState<number | null>(null);
  /**
   * What the selected version is compared with (`F-OE-012`).
   *
   * `null` means the note as it stands now, which is the usual question — "what
   * did I change since then". Any other value is another kept version, for the
   * other question: "what changed between these two moments", which is how
   * somebody retraces a decision they made twice.
   */
  const [compared, setCompared] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  // A new list means the old choice may not exist any more.
  useEffect(() => {
    setSelected(snapshots === null || snapshots.length === 0 ? null : 0);
    setCompared(null);
  }, [snapshots]);

  // Reopening the dialog starts a new version rather than finishing the last one.
  useEffect(() => {
    if (open) {
      setName('');
      setDescription('');
      setStatus(null);
    }
  }, [open]);

  const snapshot = selected === null ? undefined : snapshots?.[selected];
  /** The other side of the comparison: another version, or the note as it is now. */
  const against = compared === null ? undefined : snapshots?.[compared];
  const other = against === undefined ? current : against.body;
  const segments: readonly DiffSegment[] =
    snapshot === undefined ? [] : diffSegments(snapshot.body, other);
  /** What the two sides are, in words, for the line above the diff. */
  const againstLabel =
    against === undefined
      ? '现在'
      : against.mark === null
        ? formatCapturedAt(new Date(against.at).toISOString())
        : against.mark.name;
  const changes = segments.filter(
    (segment): segment is Extract<DiffSegment, { kind: 'change' }> =>
      segment.kind === 'change',
  );

  return (
    <Modal open={open} title="历史版本" onClose={onClose}>
      <h2 className="text-h3-d font-semibold text-text-primary">这篇文稿以前是什么样</h2>
      <p className="mt-1 text-small text-text-secondary">
        每次保存前都会留下一版，最多 20 版；恢复走的是普通写入，所以一次 Cmd+Z 就能退回。
      </p>

      {/*
        A milestone is the other half of the same idea: the automatic versions
        are taken *before* a change, and this takes one of what is here now,
        under a name somebody chose (`US-OE-012.1`).
      */}
      <div className="mt-4 rounded-control border border-border-subtle bg-bg-ui/40 p-3">
        <p className="text-small text-text-primary">给现在这一版起个名字</p>
        <p className="mt-1 text-label text-text-secondary">
          自动版本记的是时间，里程碑记的是意义：写完之后、给人看过之前，正是该留一个名字的时候。
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-label="版本名称"
            placeholder="例如：初稿完成"
            className="min-w-0 flex-1 rounded-control border border-border-default bg-bg-base px-2 py-1.5 text-small text-text-primary outline-none placeholder:text-text-disabled"
          />
          <input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            aria-label="版本说明"
            placeholder="说明（可选）"
            className="min-w-0 flex-1 rounded-control border border-border-default bg-bg-base px-2 py-1.5 text-small text-text-primary outline-none placeholder:text-text-disabled"
          />
          <button
            type="button"
            disabled={name.trim() === '' || isSaving}
            onClick={() => {
              setIsSaving(true);
              void onCreate({ name, description })
                .then((saved) => {
                  setStatus(
                    saved ? `已保存版本：${name.trim()}` : '没能保存这一版，文稿本身没有变化。',
                  );
                  if (saved) {
                    setName('');
                    setDescription('');
                  }
                })
                .finally(() => setIsSaving(false));
            }}
            className="rounded-full border border-border-default px-3 py-1.5 text-small font-semibold text-text-primary disabled:opacity-50"
          >
            保存为版本
          </button>
        </div>
        {status !== null && (
          <p role="status" className="mt-2 text-label text-text-secondary">
            {status}
          </p>
        )}
      </div>

      {snapshots !== null && snapshots.length === 0 && (
        <p className="mt-4 text-small text-text-disabled">
          还没有历史版本。改动并保存一次之后，这里就会出现上一版。
        </p>
      )}

      {snapshots !== null && snapshots.length > 0 && (
        <>
          <ul aria-label="版本" className="mt-4 max-h-40 overflow-y-auto">
            {snapshots.map((version, index) => (
              <li key={version.at}>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={index === selected}
                    onClick={() => {
                      setSelected(index);
                      /* Comparing a version with itself is not a comparison. */
                      if (index === compared) {
                        setCompared(null);
                      }
                    }}
                    className={`min-w-0 flex-1 rounded-control px-3 py-1.5 text-left text-small transition-colors ${
                      index === selected
                        ? 'bg-bg-ui text-text-primary'
                        : 'text-text-secondary hover:bg-bg-ui hover:text-text-primary'
                    }`}
                  >
                    {version.mark === null
                      ? formatCapturedAt(new Date(version.at).toISOString())
                      : `${version.mark.name} · ${formatCapturedAt(new Date(version.at).toISOString())}`}
                  </button>
                  {/*
                    The other half of a history view (`F-OE-012`): which version to
                    compare *with*. Without it the dialog can only answer "what
                    changed since then", never "what changed between these two".
                  */}
                  <button
                    type="button"
                    aria-pressed={index === compared}
                    aria-label="与这一版比较"
                    /*
                     * The row you are comparing *from* is already on the left; a
                     * version cannot be compared with itself, so that one button
                     * is out of reach rather than a click that does nothing.
                     */
                    disabled={index === selected}
                    title={index === selected ? '这一版已经在左边' : '与这一版比较'}
                    onClick={() => setCompared(index === compared ? null : index)}
                    className={`shrink-0 rounded-control px-2 py-1 text-label transition-colors disabled:opacity-40 ${
                      index === compared
                        ? 'bg-bg-ui text-text-primary'
                        : 'text-text-disabled hover:bg-bg-ui hover:text-text-primary'
                    }`}
                  >
                    比它
                  </button>
                </div>
                {/*
                  The description belongs to the version rather than to the row:
                  it is why this moment was kept, and a name without it is a
                  label somebody has to remember the meaning of.
                */}
                {version.mark !== null && version.mark.description !== '' && (
                  <p className="px-3 pb-1.5 text-label text-text-disabled">
                    {version.mark.description}
                  </p>
                )}
              </li>
            ))}
          </ul>

          {snapshot !== undefined && (
            <div className="mt-3 max-h-72 overflow-y-auto rounded-control border border-border-subtle bg-bg-base p-3">
              <p className="mb-2 text-label text-text-disabled">和「{againstLabel}」比</p>
              {changes.length === 0 ? (
                <p className="text-small text-text-disabled">这一版和它一样。</p>
              ) : (
                <ul className="space-y-2">
                  {changes.slice(0, PREVIEW_CHANGES).map((change) => (
                    <li key={change.id} className="text-small">
                      {change.before.map((line, index) => (
                        <span
                          key={`before-${index}`}
                          className="block whitespace-pre-wrap break-words text-text-disabled line-through"
                        >
                          {line === '' ? '\u00A0' : line}
                        </span>
                      ))}
                      {change.after.map((line, index) => (
                        <span
                          key={`after-${index}`}
                          className="block whitespace-pre-wrap break-words text-text-primary"
                        >
                          {line === '' ? '\u00A0' : line}
                        </span>
                      ))}
                    </li>
                  ))}
                </ul>
              )}
              {changes.length > PREVIEW_CHANGES && (
                <p className="mt-2 text-label text-text-disabled">
                  还有 {changes.length - PREVIEW_CHANGES} 处没显示。
                </p>
              )}
            </div>
          )}
        </>
      )}

      <div className="mt-4 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 items-center justify-center rounded-[8px] border border-border-default px-4 text-ui font-medium text-text-primary"
        >
          关闭
        </button>
        <button
          type="button"
          disabled={snapshot === undefined || snapshot.body === current}
          onClick={() => {
            if (snapshot !== undefined) {
              onRestore(snapshot.body);
            }
          }}
          className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white disabled:opacity-50"
        >
          恢复这一版
        </button>
      </div>
    </Modal>
  );
};

export default NoteHistoryDialog;
