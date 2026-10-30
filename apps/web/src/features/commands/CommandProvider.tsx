import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createCommandRegistry, type Command, type CommandRegistry } from './model/command';
import { isImeComposing } from '@/shared/lib/dom/ime';
import { matchesShortcut, parseShortcut } from './model/shortcut';
import { CommandContext, type CommandHost } from './command-context';
import CommandPalette from './components/CommandPalette';
import HelpSheet from './components/HelpSheet';

/** Id of the command that opens the palette itself. */
const PALETTE_COMMAND_ID = 'app.commandPalette';

/** Id of the command that shows the keyboard table. */
const SHORTCUTS_COMMAND_ID = 'app.shortcuts';

/**
 * Owns the command registry for the whole application.
 *
 * It also owns the single keyboard listener: shortcuts are properties of
 * commands, so there is exactly one place that maps a key press to an action.
 * Before this existed, each feature installed its own listener and the overall
 * key map could only be discovered by reading every file.
 *
 * @param props - Component props.
 * @returns The provider element.
 */
export const CommandProvider = ({ children }: { readonly children: ReactNode }) => {
  const registryRef = useRef<CommandRegistry | null>(null);
  registryRef.current ??= createCommandRegistry();
  const registry = registryRef.current;

  /*
   * The registry is imperative, so React cannot see that registering changed
   * anything. Mirroring the list into state keeps the palette honest without a
   * memo whose dependency React would consider unnecessary.
   */
  const [commands, setCommands] = useState<readonly Command[]>([]);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  const refreshCommands = useCallback(() => {
    setCommands(registry.list());
  }, [registry]);

  const register = useCallback(
    (id: string, resolve: () => Command) => {
      const remove = registry.register(id, resolve);
      refreshCommands();
      return () => {
        remove();
        refreshCommands();
      };
    },
    [registry, refreshCommands],
  );

  useEffect(() => {
    const remove = registry.register(PALETTE_COMMAND_ID, () => ({
      id: PALETTE_COMMAND_ID,
      title: '命令面板',
      keywords: ['command', 'palette', '命令'],
      shortcut: 'Mod+Shift+P',
      /*
       * Reachable while writing (`ADR-0062`): its commands are what a writer
       * reaches for mid-sentence, and a palette that cannot be opened from the
       * document only works once there is nothing left to do.
       */
      inEditor: true,
      run: () => setIsPaletteOpen(true),
      }));
    refreshCommands();
    return remove;
  }, [registry, refreshCommands]);

  useEffect(() => {
    const remove = registry.register(SHORTCUTS_COMMAND_ID, () => ({
      id: SHORTCUTS_COMMAND_ID,
      title: '快捷键',
      keywords: ['help', 'shortcut', 'keys', '快捷键', '帮助'],
      /*
       * The key a person presses is one character; the chord that produces it
       * is not, so matching says `Shift+?` and the palette says `?`
       * (`shortcutLabel`).
       */
      shortcut: 'Shift+?',
      shortcutLabel: '?',
      run: () => setIsHelpOpen(true),
    }));
    refreshCommands();
    return remove;
  }, [registry, refreshCommands]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) {
        return;
      }

      /*
       * A press the input method is consuming is not a chord (`ADR-0287`). A
       * pinyin keyboard commits with Enter, and a command read from that press
       * would run instead of letting the candidate through — the same bug the
       * page's own boxes had, one layer up.
       */
      if (isImeComposing(event)) {
        return;
      }

      /*
       * A chord somebody else has already handled is not ours (`ADR-0292`).
       * CodeMirror binds `Mod+[`, `Mod+]`, `Mod+Arrow*` and the rest in its own
       * key map; without this check one press would fold a document *and* run
       * the application's command for the same keys.
       */
      if (event.defaultPrevented) {
        return;
      }

      /*
       * A block editor owns every key while it is open, so Cmd+Z there stays the
       * field's own native undo instead of reaching into the journal.
       *
       * The palette is the exception, and it has to be: its commands are what a
       * writer reaches for *while writing* — folding the whole document, for one
       * (`ADR-0062`) — and a palette that cannot be opened from the document is
       * a palette that only works when there is nothing left to do.
       */
      const inEditor = target.closest('[data-org-editor]') !== null;

      const inEditable = target.closest('input, textarea, [contenteditable="true"]') !== null;

      for (const command of registry.list()) {
        if (command.shortcut === undefined) {
          continue;
        }
        if (inEditor && command.inEditor !== true) {
          continue;
        }
        const shortcut = parseShortcut(command.shortcut);
        if (shortcut === null || !matchesShortcut(event, shortcut)) {
          continue;
        }
        /*
         * A chord (`Mod+K`) is a deliberate action and must work while typing —
         * that is the whole point of a global search key. A bare key (`Enter`)
         * inside a text field is typing, so it is left alone.
         */
        if (inEditable && !shortcut.mod && !shortcut.alt) {
          continue;
        }
        /*
         * The two chords a text field owns.
         *
         * A field keeps its own typing history — `⌘Z` in the composer means "the
         * characters I just typed", and the browser is the only one that knows
         * them. Measured: with half a sentence typed into the composer, one `⌘Z`
         * took the last **committed** entry out of the file while the typed text
         * stayed in the box, and the field's own undo could not be reached at
         * all.
         *
         * **While the field has text in it.** An empty box has nothing of the
         * user's to undo, and the promise is the other one there: `⌘Z` undoes
         * what you just did (`F-OE-016`) — which, right after the composer
         * submitted a line, is that write. A rule that claimed the chord for any
         * focused field would leave "write a line, press ⌘Z" doing nothing at
         * all, and that promise is the one this application was built around.
         *
         * Everything else keeps working while typing: `⌘K` and `⌘⇧I` are
         * deliberate actions rather than text, which is why this is two keys and
         * not "no chords in a field".
         */
        const fieldText =
          target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
            ? target.value
            : (target.textContent ?? '');
        const isFieldHistory =
          shortcut.mod && !shortcut.alt && (shortcut.key === 'z' || shortcut.key === 'y');
        if (inEditable && isFieldHistory && fieldText !== '') {
          continue;
        }
        event.preventDefault();
        void registry.run(command.id);
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [registry]);

  const value = useMemo<CommandHost>(
    () => ({
      commands,
      find: (query) => registry.find(query),
      run: (id) => registry.run(id),
      openPalette: () => setIsPaletteOpen(true),
      register,
    }),
    [commands, registry, register],
  );

  return (
    <CommandContext.Provider value={value}>
      {children}
      <CommandPalette open={isPaletteOpen} onClose={() => setIsPaletteOpen(false)} />
      <HelpSheet open={isHelpOpen} commands={commands} onClose={() => setIsHelpOpen(false)} />
    </CommandContext.Provider>
  );
};
