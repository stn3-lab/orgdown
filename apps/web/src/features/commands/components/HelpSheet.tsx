import Modal from '@/shared/components/Modal';
import SheetHeader from '@/shared/components/SheetHeader';
import { describeKeys } from '@/shared/lib/text/key-glyphs';
import type { Command } from '../model/command';

interface HelpSheetProps {
  /** Whether the sheet is on screen. */
  readonly open: boolean;
  /** What is registered right now, so the list can never lie about a key. */
  readonly commands: readonly Command[];
  /** Puts the sheet away. */
  readonly onClose: () => void;
}

/** How a shortcut is written for a reader. */
const written = (command: Command): string =>
  command.shortcutLabel ?? describeKeys(command.shortcut ?? '');

/**
 * What the keyboard can do here (`ADR-0286`).
 *
 * The list is read from the command registry rather than typed out: a shortcut
 * table that is written by hand drifts the first time a key changes, and the
 * one place a person looks up a key is the one place that must be right. It is
 * therefore **this page's** list — a note's keys while a note is open — because
 * that is what the registry holds at the moment of asking.
 *
 * @param props - Component props.
 * @returns The rendered sheet.
 */
const HelpSheet = ({ open, commands, onClose }: HelpSheetProps) => {
  const rows = commands
    .filter((command) => command.shortcut !== undefined)
    .map((command) => ({ id: command.id, title: command.title, key: written(command) }))
    .sort((left, right) => left.title.localeCompare(right.title, 'zh-Hans-CN'));

  return (
    <Modal open={open} title="快捷键" onClose={onClose}>
      <SheetHeader eyebrow="键盘" title="快捷键" onClose={onClose} />
      {rows.length === 0 ? (
        <p className="text-small text-text-disabled">这一页没有自己的快捷键。</p>
      ) : (
        <dl className="grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
          {rows.map((row) => (
            <div key={row.id} className="flex items-baseline justify-between gap-4">
              <dt className="min-w-0 truncate text-small text-text-secondary">{row.title}</dt>
              <dd className="shrink-0 text-label text-text-disabled">{row.key}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="mt-5 border-t border-border-toolbar pt-3 text-caption text-text-disabled">
        采集键可以在 设置 ▸ 采集 里修改。
      </p>
    </Modal>
  );
};

export default HelpSheet;
