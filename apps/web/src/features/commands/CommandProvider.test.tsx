import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CommandProvider } from './CommandProvider';
import { useCommand } from './command-context';

interface RegistrarProps {
  readonly onChord: () => void;
  readonly onBare: () => void;
  /** What the global undo would do, when it is allowed to run (`ADR-0222`). */
  readonly onUndo?: () => void;
}

/**
 * Registers a chord and a bare-key command.
 *
 * Split out because `useCommand` needs the provider above it, so this component
 * must render *inside* `CommandProvider`.
 *
 * @param props - Handlers to observe.
 * @returns A text field to type into.
 */
const Registrar = ({ onChord, onBare, onUndo }: RegistrarProps) => {
  useCommand({ id: 'test.chord', title: '和弦命令', shortcut: 'Mod+K', run: onChord });
  useCommand({ id: 'test.bare', title: '裸键命令', shortcut: 'Enter', run: onBare });
  useCommand({ id: 'test.undo', title: '撤销', shortcut: 'Mod+Z', run: onUndo ?? (() => undefined) });

  return <input aria-label="普通输入框" />;
};

const renderFixture = (props: RegistrarProps) =>
  render(
    <CommandProvider>
      <Registrar {...props} />
    </CommandProvider>,
  );

describe('CommandProvider shortcuts', () => {
  it('fires a modifier chord even while a text field has focus', async () => {
    const user = userEvent.setup();
    const onChord = vi.fn();
    renderFixture({ onChord, onBare: vi.fn() });

    await user.click(screen.getByLabelText('普通输入框'));
    await user.keyboard('{Control>}k{/Control}');

    // Cmd+K is the global search key in every notes app; being focused in a
    // field must not disable it.
    expect(onChord).toHaveBeenCalledTimes(1);
  });

  it('leaves a chord that somebody else has already handled', async () => {
    const user = userEvent.setup();
    const onChord = vi.fn();
    /*
     * The editor's own key map claims its chords before the window sees them
     * (`ADR-0292`). This listener stands in for it: capture runs before the
     * provider's bubble listener, and the provider must not run the command on
     * top of the press that was already handled.
     */
    const claim = (event: KeyboardEvent): void => {
      if (event.ctrlKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
      }
    };
    window.addEventListener('keydown', claim, true);
    try {
      renderFixture({ onChord, onBare: vi.fn() });

      await user.click(screen.getByLabelText('普通输入框'));
      await user.keyboard('{Control>}k{/Control}');

      expect(onChord).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', claim, true);
    }
  });

  it('leaves a bare key to the text field while typing', async () => {
    const user = userEvent.setup();
    const onBare = vi.fn();
    renderFixture({ onChord: vi.fn(), onBare });

    await user.click(screen.getByLabelText('普通输入框'));
    await user.keyboard('{Enter}');

    expect(onBare).not.toHaveBeenCalled();
  });

  it('fires a bare key when focus is not inside a field', async () => {
    const user = userEvent.setup();
    const onBare = vi.fn();
    renderFixture({ onChord: vi.fn(), onBare });

    // Nothing has been focused, so the event target is the body.
    await user.keyboard('{Enter}');

    expect(onBare).toHaveBeenCalledTimes(1);
  });

  it('leaves undo to a text field that has text in it', async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    renderFixture({ onChord: vi.fn(), onBare: vi.fn(), onUndo });

    /*
     * `⌘Z` with the caret in a field means "the characters I just typed", and
     * the field is the only one that knows them. Before this rule the global
     * undo ran instead — measured in the packaged application, it took the last
     * **committed** entry out of the file while the half-typed text stayed in
     * the box (`ADR-0222`).
     */
    await user.click(screen.getByLabelText('普通输入框'));
    await user.keyboard('写到一半的字');
    await user.keyboard('{Control>}z{/Control}');

    expect(onUndo).not.toHaveBeenCalled();
  });

  it('runs the global undo when the field is empty', async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    renderFixture({ onChord: vi.fn(), onBare: vi.fn(), onUndo });

    /*
     * The other half of the rule: right after the composer submits a line the
     * box is empty, and "⌘Z undoes what you just did" (`F-OE-016`) is the write
     * — a rule that claimed the chord for any focused field would break it.
     */
    await user.click(screen.getByLabelText('普通输入框'));
    await user.keyboard('{Control>}z{/Control}');

    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it('runs the global undo when no field has the caret', async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    renderFixture({ onChord: vi.fn(), onBare: vi.fn(), onUndo });

    await user.click(document.body);
    await user.keyboard('{Control>}z{/Control}');

    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it('lets the palette open from inside a block editor, and nothing else through', async () => {
    const user = userEvent.setup();
    const onChord = vi.fn();
    renderFixture({ onChord, onBare: vi.fn() });

    /*
     * The editor owns its keys — that is what keeps Cmd+Z as its own undo — and
     * the palette is the exception, because its commands are what a writer
     * reaches for while writing (`ADR-0062`: folding the whole document).
     */
    const editor = document.createElement('div');
    editor.setAttribute('data-org-editor', 'true');
    const field = document.createElement('input');
    editor.append(field);
    document.body.append(editor);
    field.focus();

    await user.keyboard('{Meta>}k{/Meta}');
    expect(onChord).not.toHaveBeenCalled();

    await user.keyboard('{Meta>}{Shift>}p{/Shift}{/Meta}');
    expect(await screen.findByRole('dialog', { name: '命令面板' })).toBeInTheDocument();

    editor.remove();
  });

  it('answers the shortcut question from the registry rather than a table', async () => {
    const user = userEvent.setup();
    renderFixture({ onChord: vi.fn(), onBare: vi.fn() });

    await user.keyboard('{Shift>}?{/Shift}');

    // The sheet is this page's list: what a person can press here, with the
    // keys as the page registers them (`ADR-0286`).
    const sheet = await screen.findByRole('dialog', { name: '快捷键' });
    expect(within(sheet).getByText('和弦命令')).toBeInTheDocument();
    expect(within(sheet).getByText('⌘K')).toBeInTheDocument();
    // Its own key is shown the way a keyboard shows it, not the way it parses.
    expect(within(sheet).getByText('?', { selector: 'dd' })).toBeInTheDocument();
  });

  it('registers the palette command itself, so it is discoverable', async () => {
    const user = userEvent.setup();
    renderFixture({ onChord: vi.fn(), onBare: vi.fn() });

    await user.keyboard('{Control>}{Shift>}p{/Shift}{/Control}');

    expect(await screen.findByLabelText('搜索命令')).toBeInTheDocument();
  });
});
