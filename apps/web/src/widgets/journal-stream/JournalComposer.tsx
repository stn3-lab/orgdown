import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';
import { LayoutTemplate } from 'lucide-react';
import {
  applySlashCommand,
  detectSlashFragment,
  filterSlashCommands,
  pluginSlashCommand,
  SLASH_COMMANDS,
  type SlashCommand,
  type SlashFragment,
} from '@/features/slash-commands';
import { useInterval, useMemoizedFn } from 'ahooks';
import { notePath, readTemplateBlanks, type TemplateBlank } from '@orgdown/orgdown-core';
import { useOpenDocuments } from '@/features/open-documents';
import { appPluginStore, usePluginStore } from '@/features/plugins/store/plugin-store';
import { runPluginNow } from '@/features/plugins/model/run-plugin';
import { wakesOn } from '@/features/plugins/model/plugin-runs';
import { usePluginOutcomeTarget } from '@/app/providers/use-workspace-repositories';
import SlashMenu from '@/features/slash-commands/components/SlashMenu';
import LinkMenu from '@/features/link-completion/components/LinkMenu';
import { useLinkCompletion } from '@/features/link-completion';
import { useAttachmentPaste } from '@/features/attachment-paste/hooks/use-attachment-paste';
import { refusalSentence } from '@/features/attachment-paste/model/storable-attachment';
import TemplateMenu from '@/features/templates/components/TemplateMenu';
import TemplateBlanksDialog from '@/features/templates/components/TemplateBlanksDialog';
import { useTemplates } from '@/features/templates/hooks/use-templates';
import { templateInsertion, type TemplateSummary } from '@/features/templates/model/templates';
import VoiceNoteButton from '@/features/voice-capture/components/VoiceNoteButton';
import { useDismissOnOutsidePointer } from '@/shared/hooks/use-dismiss-on-outside-pointer';
import { useVoiceNote } from '@/features/voice-capture/hooks/use-voice-note';
import { insertAtCaret } from '@/shared/lib/text/insert-at-caret';
import { isImeComposing } from '@/shared/lib/dom/ime';
import { formatTimeOfDay } from '@/shared/lib/date/format-captured-at';

interface JournalComposerProps {
  /**
   * Stores the captured content.
   * @param content - Text typed by the user.
   */
  readonly onSubmit: (content: string) => Promise<void>;
  /** Whether a write is in flight. */
  readonly isSaving: boolean;
  /**
   * Whether the workspace is ready to accept writes.
   *
   * The workspace resolves its storage asynchronously and starts on an
   * in-memory carrier, so accepting input before that finishes would silently
   * write to a store that is about to be discarded.
   */
  readonly disabled?: boolean;
  /**
   * Bumped by the toolbar's compose button to put the caret back in the prompt.
   *
   * A number rather than a boolean: pressing "+" twice has to work twice, and a
   * value that changes is what an effect can react to.
   */
  readonly focusSignal?: number;
  /**
   * The inline journal prompt, or the compact floating capture rail drawn by
   * the timeline (`docs/design-system.md`). Inline remains the default so
   * existing surfaces keep their writing area and menus.
   */
  readonly variant?: 'inline' | 'floating';
  /**
   * Whether the row has detached from the live end of the stream.
   *
   * The page owns the scroll position, so it owns this answer too (`ADR-0269`).
   * The node stays the same — the draft, the caret and the menus never remount —
   * and only its dress changes: the time column leaves and the row becomes a
   * slim bar over the page.
   */
  readonly isFloating?: boolean;
}

const MAX_HEIGHT_PX = 320;

/** Keys whose release can leave the caret somewhere new. */
const CARET_MOVING_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
]);

/**
 * The always-present input at the top of the journal.
 *
 * This is the whole point of the journal surface: opening the Inbox puts the
 * caret in an input, so capturing is typing rather than filling in a form.
 * Enter commits and the field is ready for the next thought; Shift+Enter adds a
 * line, matching every outliner and chat input people already use.
 *
 * @param props - Component props.
 * @returns The rendered composer.
 */
const JournalComposer = ({
  onSubmit,
  isSaving,
  disabled = false,
  focusSignal = 0,
  variant = 'inline',
  isFloating = false,
}: JournalComposerProps) => {
  const [draft, setDraft] = useState('');
  const [slashFragment, setSlashFragment] = useState<SlashFragment | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  /**
   * What the last file gesture was told (`ADR-0145`).
   *
   * A file that is too large, empty or of a type this box does not take used to
   * be **silence**: the paste did nothing, and nothing said so. The sentence is
   * the same one the Inbox and a note give, because it is the same rule
   * (`refusalSentence`).
   */
  const [notice, setNotice] = useState<string | null>(null);
  const [nowAt, setNowAt] = useState(() => new Date());
  useInterval(() => {
    setNowAt(new Date());
  }, 30_000);
  const nowTime = formatTimeOfDay(nowAt.toISOString());
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  /** The region the menu belongs to: a press outside it puts the menu away. */
  const composerRef = useRef<HTMLDivElement>(null);
  /** The picker `/${'图片'}` opens; the command cannot carry a file it has not got. */
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const attachments = useAttachmentPaste();

  /*
   * A finished recording arrives as a link, and lands where the user was
   * writing — the same place a pasted file does (`F-CI-005`).
   */
  const voice = useVoiceNote(
    useCallback((link: string) => {
      const element = textareaRef.current;
      if (element === null) {
        return;
      }
      const insertion = insertAtCaret(
        element.value,
        element.selectionStart ?? element.value.length,
        element.selectionEnd ?? element.value.length,
        link,
      );
      pendingSelection.current = { start: insertion.caret, end: insertion.caret };
      setDraft(insertion.text);
      element.focus();
    }, []),
  );

  /*
   * Caret to restore after an insertion. React re-renders the controlled
   * textarea with the new value, which would otherwise jump the caret to the
   * end and make the multi-line insertions useless.
   */
  const pendingSelection = useRef<{ start: number; end: number } | null>(null);

  const resize = useCallback(() => {
    const element = textareaRef.current;
    if (element === null) {
      return;
    }
    // jsdom reports a zero scrollHeight; setting the height from it would
    // collapse the field in tests and in any environment without layout.
    if (element.scrollHeight === 0) {
      return;
    }
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, []);

  // Focus on mount so the user can start typing without touching the mouse.
  useEffect(() => {
    if (!disabled) {
      textareaRef.current?.focus({ preventScroll: true });
    }
  }, [disabled]);

  useEffect(resize, [draft, resize]);

  // Asked to write: the caret goes to the prompt, and the page scrolls to it.
  useEffect(() => {
    if (focusSignal > 0) {
      textareaRef.current?.focus();
    }
  }, [focusSignal]);

  useLayoutEffect(() => {
    const element = textareaRef.current;
    const pending = pendingSelection.current;
    if (element !== null && pending !== null) {
      element.setSelectionRange(pending.start, pending.end);
      pendingSelection.current = null;
    }
  }, [draft]);

  /*
   * The plugins a writer can reach from here (`ADR-0159`): a plugin that asked
   * to be run as a command is offered where the writing happens, not only in the
   * palette. Enabled ones only — the store is the authority on that — and the
   * rows are built by the menu's own model, so a plugin row filters, groups and
   * applies like every other row.
   */
  const { plugins } = usePluginStore();
  const documents = useOpenDocuments();
  const outcomes = usePluginOutcomeTarget();
  const pluginRows = useMemo(
    () =>
      plugins
        .filter((plugin) => wakesOn(plugin, 'command'))
        .map((plugin) => pluginSlashCommand(plugin)),
    [plugins],
  );
  const menuCommands =
    slashFragment === null
      ? []
      : filterSlashCommands(slashFragment.query, [...SLASH_COMMANDS, ...pluginRows]);
  /**
   * Whether the menu is on screen, and whether it owns the keys.
   *
   * Two questions, because a fragment that matches nothing still shows the menu
   * (`ADR-0116`: a menu that vanishes silently looks broken) while the keys go
   * back to what they were — Enter submits the entry, which is what it did before
   * anybody typed a slash.
   */
  const showsSlashMenu = slashFragment !== null;
  const isMenuOpen = menuCommands.length > 0;

  /*
   * The same picker the editors use (`F-OE-009`), over a textarea instead of
   * CodeMirror: the hook owns the fragment, the rows and the keys, and this
   * component only says how to write into the field it holds.
   */
  const link = useLinkCompletion({
    onWrite: ({ from, to }, insertion) => {
      const element = textareaRef.current;
      if (element === null) {
        return;
      }
      const value = `${element.value.slice(0, from)}${insertion}${element.value.slice(to)}`;
      pendingSelection.current = {
        start: from + insertion.length,
        end: from + insertion.length,
      };
      setDraft(value);
    },
  });

  /** Re-reads both menus from the field, e.g. after the caret moves. */
  const syncFragments = (element: HTMLTextAreaElement) => {
    const caret = element.selectionStart ?? element.value.length;
    const lineFrom = element.value.lastIndexOf('\n', caret - 1) + 1;
    const lineBreak = element.value.indexOf('\n', caret);
    const lineEnd = lineBreak === -1 ? element.value.length : lineBreak;
    setSlashFragment(detectSlashFragment(element.value, caret));
    // A textarea has no layout to measure, so the picker renders below it.
    link.onCaretContext({
      lineText: element.value.slice(lineFrom, lineEnd),
      lineFrom,
      caret,
      bottom: null,
      left: null,
    });
  };

  const applyCommand = (command: SlashCommand) => {
    const element = textareaRef.current;
    if (element === null || slashFragment === null) {
      return;
    }
    const result = applySlashCommand(element.value, slashFragment, command);
    pendingSelection.current = { start: result.caret, end: result.caret };
    setDraft(result.value);
    setSlashFragment(null);
    setSlashIndex(0);
    /*
     * A command that asks for a file (`/图片`) has removed its own fragment by
     * now, so the caret is exactly where the slash was — and the link will land
     * there (`ADR-0081`). The picker is the same one a document's `/图片` opens:
     * the box takes a pasted screenshot and now takes a chosen one too, because a
     * reader with only a keyboard had no way to attach anything (`ADR-0116`).
     */
    if (command.action === 'attach') {
      pendingAttach.current = result.caret;
      attachmentInputRef.current?.click();
    }

    /*
     * A plugin row runs the plugin (`ADR-0159`). The fragment is gone by now, so
     * the entry the user was writing is untouched — a plugin does not write
     * (`ADR-0036`), and what it asked for is applied by the application and said
     * in the corner notice, exactly as it is when the palette runs it.
     */
    if (command.plugin !== undefined) {
      void runPluginRow(command.plugin);
    }
  };

  /**
   * Runs one plugin the user chose from the menu.
   *
   * The same call the palette makes, with the same input: the note in front, when
   * the plugin is one that reads a file.
   *
   * @param id - The plugin's id, as the menu row carried it.
   */
  const runPluginRow = useMemoizedFn(async (id: string) => {
    const plugin = plugins.find((candidate) => candidate.id === id);
    if (plugin === undefined) {
      return;
    }
    const active = documents?.active ?? null;
    const path =
      plugin.permissions.includes('workspace:read') && active !== null
        ? notePath(active)
        : undefined;
    await runPluginNow(plugin, 'command', { path }, { store: appPluginStore, outcomes });
  });

  /**
   * Where a chosen file's link should land, once the picker comes back.
   *
   * The dialog is asynchronous and steals the caret, so the position is remembered
   * when the command runs rather than read afterwards.
   */
  const pendingAttach = useRef<number | null>(null);

  /** Stores what the picker returned and writes the links where the slash was. */
  const attachFiles = async (files: readonly File[]): Promise<void> => {
    const element = textareaRef.current;
    const at = pendingAttach.current;
    pendingAttach.current = null;
    if (element === null || at === null || files.length === 0) {
      return;
    }
    const { insertion, refused } = await attachments.pasteFiles({
      value: element.value,
      selectionStart: at,
      selectionEnd: at,
      files,
    });
    setNotice(refusalSentence(refused));
    if (insertion === null) {
      return;
    }
    pendingSelection.current = { start: insertion.caret, end: insertion.caret };
    setDraft(insertion.text);
  };

  const { templates } = useTemplates();
  const [isTemplateMenuOpen, setIsTemplateMenuOpen] = useState(false);
  /**
   * The template that is waiting for its blanks (`ADR-0195`).
   *
   * Held here rather than inside the dialog so the dialog has no idea what a
   * template is: it shows questions and hands back answers.
   */
  const [asking, setAsking] = useState<{
    readonly template: TemplateSummary;
    readonly blanks: readonly TemplateBlank[];
  } | null>(null);

  /**
   * Puts a template into the draft (`F-OE-011`, `ADR-0019`).
   *
   * The text is expanded on the way in and then belongs to the user: it can be
   * edited, partly deleted, or abandoned, and nothing remembers where it came
   * from. The caret lands at the end of the template, which is where the next
   * thing to fill in is.
   *
   * A template that asks for its blanks is asked **first** (`ADR-0195`): the
   * draft is not touched until the questions are answered, so cancelling leaves
   * what the user was writing exactly as it was.
   *
   * @param template - Template the user chose.
   * @param answers - Answers to its blanks, in order.
   */
  const applyTemplate = (template: TemplateSummary, answers: readonly string[] = []) => {
    const element = textareaRef.current;
    if (element === null) {
      return;
    }

    const insertion = templateInsertion(
      element.value,
      element.selectionStart ?? element.value.length,
      element.selectionEnd ?? element.value.length,
      template,
      undefined,
      answers,
    );
    pendingSelection.current = { start: insertion.caret, end: insertion.caret };
    setDraft(insertion.text);
    setIsTemplateMenuOpen(false);
    setSlashFragment(null);
  };

  /** Asks a template for its blanks, or uses it straight away when it has none. */
  const chooseTemplate = (template: TemplateSummary): void => {
    const blanks = readTemplateBlanks(template.text);
    if (blanks.length === 0) {
      applyTemplate(template);
      return;
    }
    setAsking({ template, blanks });
  };

  /**
   * A pasted screenshot becomes a file in the workspace and a `file:` link in
   * the draft (`F-CI-002` AC4). The browser keeps its own behaviour for
   * everything else — pasting text must stay exactly as it was.
   */
  const handlePaste = async (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = [...event.clipboardData.files];
    if (files.length === 0) {
      return;
    }

    const element = event.currentTarget;
    const { insertion, refused } = await attachments.pasteFiles({
      value: element.value,
      selectionStart: element.selectionStart ?? element.value.length,
      selectionEnd: element.selectionEnd ?? element.value.length,
      files,
    });

    /*
     * A paste that stored nothing is still an answer: the sentence goes up, and
     * the browser's own behaviour is left alone — a clipboard that carries text
     * *and* a file should still paste the text.
     */
    setNotice(refusalSentence(refused));
    if (insertion === null) {
      return;
    }

    event.preventDefault();
    pendingSelection.current = { start: insertion.caret, end: insertion.caret };
    setDraft(insertion.text);
  };

  /*
   * A press anywhere else puts the menu away (`ADR-0116`): the menu is anchored
   * under the box, and a reader who clicked into the timeline has moved on.
   */
  useDismissOnOutsidePointer(
    showsSlashMenu,
    (target) => composerRef.current?.contains(target) === true,
    () => {
      setSlashFragment(null);
    },
  );

  const submit = async () => {
    const content = draft.trim();
    if (content === '' || isSaving || disabled) {
      return;
    }
    await onSubmit(content);
    setDraft('');
    // The entry that was written is the answer to the gesture; a sentence about
    // a file from before it is stale (`ADR-0145`).
    setNotice(null);
    textareaRef.current?.focus({ preventScroll: true });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    /*
     * The input method's Enter commits what the candidate window is showing;
     * it is not this box's Enter (`ADR-0287`). Acting on it sent the pinyin as
     * the first record of every capture typed in Chinese.
     */
    if (isImeComposing(event)) {
      return;
    }
    /*
     * An open link picker owns the keys first: while the user is choosing a
     * note, Enter writes the link rather than posting a half-finished one.
     */
    if (link.onMenuKey(event.key)) {
      event.preventDefault();
      return;
    }

    /*
     * Escape puts the menu away whether or not it has rows: a reader who typed a
     * fragment that matched nothing pressed the slash themselves, and clearing
     * their whole draft instead would be the worst answer available.
     */
    if (showsSlashMenu && event.key === 'Escape') {
      event.preventDefault();
      setSlashFragment(null);
      return;
    }

    if (isMenuOpen) {
      // The menu owns these keys while it has rows, so Enter inserts instead of
      // submitting.
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setSlashIndex((index) => (index + 1) % menuCommands.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setSlashIndex((index) => (index - 1 + menuCommands.length) % menuCommands.length);
        return;
      }
      if ((event.key === 'Enter' && !event.shiftKey) || event.key === 'Tab') {
        event.preventDefault();
        const command = menuCommands[slashIndex];
        if (command !== undefined) {
          applyCommand(command);
        }
        return;
      }
    }

    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submit();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      setDraft('');
    }
  };

  return (
    /*
     * The writing prompt is a field on the paper, not a floating capsule: where
     * a thought begins is said by its place at the end of the stream, and the
     * composer only lifts off the page when the reader has scrolled away from
     * it (`docs/design-system.md` §4). Once detached it is a panel rather than
     * a strip — `prompt-surface`, a hairline, the overlay shadow (`ADR-0271`) —
     * because a box that follows the reader over the text has to look like it
     * is on top of it.
     *
     * It carries `data-field-focus="caret"`: the prompt holds the caret from the
     * moment the page opens, so a focus ring around it would be permanent frame,
     * not a sign of focus (`ADR-0273`). Its state is the caret, and the axis
     * under the words turning from dashed to solid — the record is being made.
     */
    <div
      ref={composerRef}
      data-field
      data-field-focus="caret"
      data-composer
      data-composer-variant={variant}
      data-composer-floating={isFloating ? 'true' : undefined}
      className={
        variant === 'floating'
          ? 'group/composer pointer-events-auto relative flex h-11 min-h-11 items-center gap-2.5 rounded-[12px] border border-border-subtle bg-bg-content px-3.5 shadow-overlay'
          : isFloating
            ? /*
               * Detached, the prompt is an object of its own: its own paper
               * (`prompt-surface`, one step away from the card), a hairline and
               * the overlay's shadow. It used to be a full-width strip of the
               * card's own colour with a gradient over the text, which read as
               * the page fading rather than as something standing on it.
               */
              'group/composer relative grid grid-cols-1 rounded-overlay border border-border-subtle bg-prompt-surface p-3 shadow-overlay group-focus-within/composer:border-border-default'
            : 'group/composer relative grid grid-cols-1 pt-[7px] sm:grid-cols-[54px_minmax(0,1fr)] sm:gap-4'
      }
    >
      {variant === 'floating' && (
        <span
          aria-hidden="true"
          className="grid size-6 shrink-0 place-items-center rounded-[3px] bg-bg-ui text-ui text-text-secondary"
        >
          +
        </span>
      )}
      {variant === 'inline' && !isFloating && (
        <span
          data-composer-now
          className="mt-[-2px] hidden w-full justify-self-end self-start pr-1 text-right sm:flex sm:flex-col sm:items-end"
        >
          <span className="font-mono text-label leading-4 tabular-nums text-text-secondary group-focus-within/composer:text-text-primary">
            现在
          </span>
          {nowTime !== '' && (
            <span className="mt-0.5 font-mono text-caption leading-3 tabular-nums text-text-disabled">
              {nowTime}
            </span>
          )}
        </span>
      )}
      <div
        data-composer-axis
        className={
          variant === 'floating'
            ? 'relative min-w-0 flex-1'
            : isFloating
              ? 'relative min-w-0'
              : 'relative min-w-0 border-l border-dashed border-border-default pb-2 pl-4 group-focus-within/composer:border-solid'
        }
      >
        {variant === 'inline' && !isFloating && (
          <span
            aria-hidden="true"
            className={`absolute -left-[3px] top-2 size-1.5 rounded-full ring-4 ring-bg-content transition-colors ${
              draft === '' ? 'bg-text-disabled' : 'bg-brand-primary'
            }`}
          />
        )}
        {/*
          Detached, the panel keeps one word: *when* this lands. "新记录 · 写进
          今天" explained what the box already is — a box at the live end of the
          journal — and a page that explains itself is a page that has not
          decided what it is (`AGENTS.md`, `ADR-0271`). At the live end even
          that word is unnecessary: the row's own place says it.
        */}
        {variant === 'inline' && isFloating && (
          <div className="mb-1 flex items-center gap-1.5 text-caption text-text-secondary group-focus-within/composer:text-text-primary">
            现在
          </div>
        )}
      <textarea
          ref={textareaRef}
          value={draft}
          /*
           * The field itself is **never disabled** (`ADR-0259`), and that is a
           * defect fix rather than a preference: a node created `disabled` keeps
           * refusing text after it becomes usable. Measured on a direct load at
           * `/timeline` — the caret was in the box, `disabled` and `readOnly`
           * were both false, no `keydown`/`keypress` was cancelled, no
           * `beforeinput` fired, and every keystroke was dropped until something
           * forced a repaint. The gate belongs where the act is: `submit()`
           * refuses while the workspace is still being read, and the words stay
           * in the box until it can file them.
           */
          onChange={(event: ChangeEvent<HTMLTextAreaElement>) => {
            setDraft(event.target.value);
            syncFragments(event.target);
            setSlashIndex(0);
          }}
          onKeyDown={handleKeyDown}
          onPaste={(event) => {
            void handlePaste(event);
          }}
          onKeyUp={(event) => {
            /*
             * Only re-read the fragment when the caret may have moved. Doing it
             * unconditionally resurrects the menu after Escape or Enter, because
             * at that moment the field still holds the pre-render value.
             */
            if (CARET_MOVING_KEYS.has(event.key)) {
              syncFragments(event.currentTarget);
            }
          }}
          onClick={(event) => syncFragments(event.currentTarget)}
          /*
           * Two rows, not one: the journal's whole purpose is writing, and a
           * single line made a thought look like a search box. The field still
           * grows with what is typed, up to `MAX_HEIGHT_PX`.
           */
          rows={2}
          aria-label="写点什么"
          placeholder="写一句…"
          /*
           * The face a record is read in (`ADR-0289`): what is written here
           * must not change type the moment it becomes an entry.
           */
          className={
            variant === 'floating'
              ? 'w-full resize-none overflow-hidden bg-transparent pr-[78px] font-content-serif text-record text-text-primary outline-none placeholder:text-text-disabled'
              : 'block min-h-[3rem] w-full resize-none overflow-hidden bg-transparent py-0.5 font-content-serif text-record leading-[1.62] text-text-primary outline-none placeholder:text-text-disabled'
          }
        />
        {showsSlashMenu && (
          <SlashMenu
            commands={menuCommands}
            activeIndex={slashIndex}
            onSelect={applyCommand}
            onHover={setSlashIndex}
          />
        )}
        {/*
          The picker `/图片` opens in the box (`ADR-0116`): the same accept list and
          the same reset as the note editor's, so choosing the same picture twice
          works.
        */}
        <input
          ref={attachmentInputRef}
          type="file"
          multiple
          accept="image/*,audio/*,video/*,application/pdf"
          aria-label="选择要插入的附件"
          className="hidden"
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = '';
            void attachFiles(files);
          }}
        />
        {link.menu !== null && (
          <LinkMenu
            scope={link.scope}
            rows={link.rows}
            query={link.menu.fragment.query}
            activeIndex={link.activeIndex}
            onSelect={link.select}
            onHover={link.setActiveIndex}
          />
        )}
        {isTemplateMenuOpen && (
          <TemplateMenu
            templates={templates ?? []}
            onSelect={chooseTemplate}
          />
        )}
        {/*
          The questions a template asks (`ADR-0195`). Its answers are the only
          thing that goes into the draft; cancelling leaves the box as it was.
        */}
        <TemplateBlanksDialog
          open={asking !== null}
          blanks={asking?.blanks ?? []}
          onCancel={() => setAsking(null)}
          onUse={(answers) => {
            const template = asking?.template;
            setAsking(null);
            if (template !== undefined) {
              applyTemplate(template, answers);
            }
          }}
        />
        {/*
          Said where the gesture happened, in the tone every refusal uses
          (`ADR-0145`): too large, empty, or a type this box does not take.
        */}
        {notice !== null && (
          <p role="status" className="mt-1 text-label text-functional-error">
            {notice}
          </p>
        )}
        {/*
          The footer's two controls are the two things a template is for: bring
          one in, or say something out loud and let the words land here.
        */}
        <div
          className={
            variant === 'floating'
              ? 'absolute right-0 top-1/2 flex -translate-y-1/2 items-center gap-0.5'
              : 'mt-1 flex min-h-6 items-center justify-between gap-3'
          }
        >
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="模板"
              aria-expanded={isTemplateMenuOpen}
              onClick={() => setIsTemplateMenuOpen((open) => !open)}
              className={`flex h-7 items-center gap-1 rounded-[8px] px-2 text-label transition-colors ${
                isTemplateMenuOpen
                  ? 'bg-bg-ui text-text-primary'
                  : 'text-text-disabled hover:bg-bg-ui-hover hover:text-text-primary'
              }`}
            >
              <LayoutTemplate aria-hidden="true" className="h-3.5 w-3.5" />
              <span className={variant === 'floating' ? 'sr-only' : undefined}>模板</span>
            </button>
            <VoiceNoteButton voice={voice} variant={variant === 'floating' ? 'icon' : 'chip'} />
          </div>
          {/*
            The action appears with the first character and leaves with the
            last: an empty row has nothing to submit, so it offers no button.
            Enter still submits (`ADR-0269`).
          */}
          {variant === 'inline' && draft.trim() !== '' && (
            <button
              type="button"
              aria-label="记下"
              onClick={() => {
                void submit();
              }}
              className="flex h-6 items-center rounded-control px-1 text-label font-medium text-text-secondary transition-colors hover:text-text-primary"
            >
              ↵ 记下
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default JournalComposer;
