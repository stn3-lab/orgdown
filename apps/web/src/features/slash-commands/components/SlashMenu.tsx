import { groupedSlashCommands, type SlashCommand } from '../model/slash-menu';

interface SlashMenuProps {
  /** Commands to offer, already filtered. */
  readonly commands: readonly SlashCommand[];
  /** Index of the highlighted row. */
  readonly activeIndex: number;
  /** Applies a command. */
  readonly onSelect: (command: SlashCommand) => void;
  /** Tracks the pointer so hover and keyboard agree on the active row. */
  readonly onHover: (index: number) => void;
}

/**
 * The insertion menu for slash commands (`F-OE-015`).
 *
 * Drawn in **sections** (`ADR-0116`): a writer looking for a block skips the
 * task rows, and a reader who has typed a filter sees only the sections that
 * survived it. When nothing survives, the menu says so instead of vanishing —
 * a menu that disappears silently is a menu that looks broken (`AC-OE-015.1`).
 *
 * Anchored below the composer rather than at the caret. Measuring a caret
 * inside a textarea means mirroring the text into a hidden element, and the
 * composer sits at the top of the page with nothing between it and the menu —
 * so the simpler placement has no practical cost. Change it when the editor
 * gains a real caret-positioning layer.
 *
 * @param props - Component props.
 * @returns The rendered menu.
 */
const SlashMenu = ({ commands, activeIndex, onSelect, onHover }: SlashMenuProps) => (
  <ul
    aria-label="插入元素"
    className="mt-2 max-h-64 overflow-y-auto rounded-[12px] border border-border-subtle bg-bg-subtle py-1 shadow-overlay"
  >
    {commands.length === 0 && (
      <li className="px-3 py-1.5 text-small text-text-disabled">没有这个命令。</li>
    )}
    {groupedSlashCommands(commands).map((section) => (
      <li key={section.group}>
        <p className="px-3 pb-0.5 pt-1.5 text-label text-text-disabled">{section.label}</p>
        <ul aria-label={section.label}>
          {section.commands.map((command) => {
            /*
             * The keyboard's index is the position in the **flat** list the host
             * filters, so it is counted here rather than taken from the section:
             * two counts of the same thing is one count that can disagree.
             */
            const index = commands.indexOf(command);
            return (
              <li key={command.name}>
                <button
                  type="button"
                  // Keep focus in the textarea so the caret never jumps.
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => onHover(index)}
                  onClick={() => onSelect(command)}
                  className={`flex w-full items-baseline gap-3 px-3 py-1.5 text-left text-small ${
                    index === activeIndex
                      ? 'bg-bg-ui text-text-primary'
                      : 'text-text-secondary hover:bg-bg-ui-hover'
                  }`}
                >
                  <span className="font-medium">/{command.name}</span>
                  <span className="text-text-disabled">{command.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </li>
    ))}
  </ul>
);

export default SlashMenu;
