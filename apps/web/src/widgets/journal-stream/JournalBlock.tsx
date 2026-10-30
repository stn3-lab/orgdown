import { useEffect, useMemo, useRef, useState } from 'react';
import { journalReference, toggleCheckboxOnLine } from '@orgdown/orgdown-core';
import type { RelatedEntry } from '@orgdown/orgdown-index';
import DocumentText from '@/shared/components/DocumentText';
import OverflowMenu, { type OverflowMenuItem } from '@/shared/components/OverflowMenu';
import {
  formatEntryStamp,
  formatJournalDay,
  formatTimeOfDay,
} from '@/shared/lib/date/format-captured-at';
import { classifyLink } from '@/shared/lib/org/classify-link';
import { useNoteNames } from '@/shared/lib/org/note-names';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import { OrgEditor, type OrgEditorHandle } from '@/features/org-editor';
import { DEFAULT_EDITOR_MODE, type EditorMode } from '@/shared/lib/settings/editor-mode';
import LinkMenu from '@/features/link-completion/components/LinkMenu';
import { useLinkCompletion } from '@/features/link-completion';
import AttachmentMedia from '@/entities/attachment/ui/AttachmentMedia';
import { useTranscribe } from '@/features/voice-capture/hooks/use-transcribe';
import { appendTranscript } from '@/features/voice-capture/model/append-transcript';
import { transcriptIn } from '@/features/voice-capture/model/transcript-in';
import ConversationThread from '@/features/ai-assist/components/ConversationThread';
import type { EntryConversation } from '@/features/ai-assist/use-entry-conversation';
import type { LinkAction } from '@/shared/lib/org/classify-link';
import { ENTRY_ID_ATTRIBUTE } from '@/features/quick-capture/model/capture-seed';
import { useDeclareChatContext } from '@/features/universal-chat/model/declared-context';
import type { ChatContextItem } from '@/features/universal-chat/model/context';
import type { AppliedRules } from '@/features/tag-rules/model/tag-rules';
import { isNextStepContent } from '@/widgets/journal-stream/record-filter';

interface JournalBlockProps {
  /** Entry to display, together with the bucket file that holds it. */
  readonly entryRef: JournalEntryRef;
  /** Saves edited content. */
  readonly onSave: (ref: JournalEntryRef, content: string) => Promise<void>;
  /** Deletes the entry. */
  readonly onDelete: (ref: JournalEntryRef) => Promise<void>;
  /**
   * Called with the raw tag token when a tag is activated.
   */
  readonly onTagClick?: ((tagToken: string) => void) | undefined;
  /** Moves the entry past its neighbouring sibling. */
  readonly onMove?: ((ref: JournalEntryRef, direction: 'up' | 'down') => Promise<void>) | undefined;
  /**
   * Promotes the entry into a standalone note, keeping the original
   * (`F-CI-001` AC4).
   */
  readonly onPromote?:
    | ((ref: JournalEntryRef, selection: string | null) => void)
    | undefined;
  /**
   * Keeps this entry as a template to start from (`F-OE-011` US-OE-011.2).
   *
   * What gets kept is what is written here: the shape someone arrived at after
   * writing it once, which is exactly when the thought "I will want this again"
   * occurs.
   */
  readonly onSaveAsTemplate?: ((ref: JournalEntryRef) => void) | undefined;
  /**
   * Whether the journal is picking entries instead of being read
   * (`F-IA-007`: several entries become one note).
   *
   * While it is on, the card stops being an editor: clicking it chooses it, and
   * its own actions step out of the way. A card that could be both edited and
   * chosen would make every click a question.
   */
  readonly isSelecting?: boolean | undefined;
  /** Whether this entry is among the chosen ones. */
  readonly isSelected?: boolean | undefined;
  /** Chooses or unchoses this entry. */
  readonly onToggleSelect?: ((id: string) => void) | undefined;
  /** Asks the user's local agent to rewrite the entry (`F-IA-001`). */
  readonly onPolish?: ((ref: JournalEntryRef) => void) | undefined;
  /** Whether an agent is working, so the action can be disabled. */
  readonly isPolishing?: boolean | undefined;
  /** Entries this one is related to, with the reason (`F-IA-005`). */
  readonly related?: readonly RelatedEntry[] | undefined;
  /**
   * Opens a suggested entry.
   * @param entryId - Identifier of the entry to open.
   */
  readonly onOpenRelated?: ((entryId: string) => void) | undefined;
  /**
   * Asks for tag suggestions (`F-IA-002`).
   *
   * The page owns the suggestions themselves: an unattended one can arrive
   * after a capture without this block ever being asked.
   *
   * @param ref - The entry to look at.
   */
  readonly onSuggestTags?: ((ref: JournalEntryRef) => void) | undefined;
  /** Tags the page is currently offering for this entry. */
  readonly suggestedTags?: readonly string[] | undefined;
  /**
   * What the workspace's rules did to this entry (`F-IA-002` US-IA-002.4).
   *
   * The write is the user's own — they wrote the condition and the tags — so
   * nothing here needs confirming. But a tag that appeared without anybody
   * typing it has to be able to say where it came from, which is this line and
   * the `Cmd+Z` every other write answers to.
   */
  readonly ruleTags?: AppliedRules | undefined;
  /**
   * Reports that a suggestion was accepted, so the page can stop offering it.
   * @param ref - The entry that changed.
   * @param tag - The tag that was added.
   */
  readonly onTagAccepted?: ((ref: JournalEntryRef, tag: string) => void) | undefined;
  /** Whether an agent is working, so the action can be disabled. */
  readonly isSuggesting?: boolean | undefined;
  /**
   * Opens a conversation about this entry (`F-IA-007`).
   * @param ref - The entry to discuss.
   */
  readonly onConverse?: ((ref: JournalEntryRef) => void) | undefined;
  /**
   * The open conversation, when this is the block being discussed.
   *
   * Owned by the page so that only one conversation is live at a time, and so
   * that a reply survives the block re-rendering underneath it.
   */
  readonly conversation?: EntryConversation | undefined;
  /** How many entries reference this one (`F-OE-009`). */
  readonly backlinkCount?: number | undefined;
  /**
   * The entry this one was captured from, when it was (`F-CI-004.7`).
   *
   * The reference is what the file stores; the label is resolved by the page,
   * which is the only place that knows what the referenced document is called
   * today.
   */
  readonly captureSource?:
    | { readonly reference: string; readonly label: string }
    | undefined;
  /**
   * The plugin that proposed this entry, when one did (`ADR-0161`).
   *
   * The file stores the id; the label is resolved by the page, which is the only
   * place that knows what the plugin is called today — and when the plugin is
   * gone, the id is what is left, which is the honest thing to show.
   */
  readonly proposedBy?: string | undefined;
  /**
   * Shows the entries that reference this one.
   * @param id - Identifier of the referenced entry.
   */
  readonly onShowBacklinks?: ((id: string) => void) | undefined;
  /**
   * Opens a link written inside the entry (`F-OE-009`), whether it is read or
   * being edited.
   * @param action - Where the link leads.
   */
  readonly onOpenLink?: ((action: LinkAction) => void) | undefined;
  /**
   * Whether this entry was just opened from a link, so it should announce
   * itself instead of leaving the user to hunt for it.
   */
  readonly isHighlighted?: boolean | undefined;
  /**
   * How Org's syntax is drawn while the entry is being edited (`ADR-0044`).
   *
   * Handed down rather than read here because the page already holds the
   * workspace settings, and two readers of the same setting are two chances to
   * disagree about what it says.
   */
  readonly editorMode?: EditorMode | undefined;
  /**
   * Whether Org's values are drawn as shapes (`ADR-0257`).
   *
   * Read from the workspace setting by the page and passed down, like the
   * editing mode itself: the card and the editor it becomes read one answer, so
   * opening an entry cannot change what its values look like.
   */
  readonly renderValues?: boolean | undefined;
}

/**
 * One journal block, rendered the way an outliner renders a bullet.
 *
 * The reading surface stays clean: only the bullet, the content and a muted
 * timestamp are always visible, and the controls appear on hover or keyboard
 * focus. Editing happens in place rather than in a dialog, so the page never
 * turns into a form.
 *
 * @param props - Component props.
 * @returns The rendered block.
 */
const JournalBlock = ({
  entryRef,
  onSave,
  onDelete,
  onTagClick,
  onMove,
  onPromote,
  onSaveAsTemplate,
  isSelecting = false,
  isSelected = false,
  onToggleSelect,
  onPolish,
  isPolishing = false,
  related,
  onOpenRelated,
  onSuggestTags,
  suggestedTags,
  ruleTags,
  onTagAccepted,
  isSuggesting = false,
  onConverse,
  conversation,
  backlinkCount,
  captureSource,
  proposedBy,
  onShowBacklinks,
  onOpenLink,
  isHighlighted = false,
  editorMode = DEFAULT_EDITOR_MODE,
  renderValues = false,
}: JournalBlockProps) => {
  const { entry } = entryRef;
  // The filter row asks the same question (`ADR-0283`), so the mark is defined
  // once: a row the filter calls a to-do is the row that draws a checkbox.
  const isNextStep = isNextStepContent(entry.content);
  /*
   * Only a row that is something *other* than an ordinary capture says so
   * (`ADR-0271`). "捕获" over every record was a label with no information in
   * it — the whole page is captures — and it made the two labels that do carry
   * something read as one of three equal kinds.
   */
  const entryKind =
    captureSource !== undefined
      ? { label: '读到这里', dot: 'bg-accents-teal' }
      : isNextStep
        ? { label: '下一步', dot: 'bg-accents-amber' }
        : null;
  /** How the entry is named when a screen reader reads the choice. */
  const entryLabel = formatEntryStamp(entry.createdAt);
  const rootRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<OrgEditorHandle>(null);
  /** Which note a name written in a link points at (`ADR-0153`). */
  const notes = useNoteNames();
  // Written from the shared name, so the capture command that reads it back
  // cannot be looking for an attribute nothing sets.
  const entryAnchor = { [ENTRY_ID_ATTRIBUTE]: entry.id } as const;
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(entry.content);
  /**
   * What is selected in this entry's editor, when one is open.
   *
   * The chat may read it (`F-IA-009`, `ADR-0026`): a paragraph someone is
   * halfway through is exactly the material a question is about.
   */
  const [selection, setSelection] = useState<{ readonly from: number; readonly to: number } | null>(
    null,
  );
  /*
   * An entry can point at a note as easily as a note can point at another one
   * (`F-OE-009`): the same picker, over the same editor, writing through the
   * same one-dispatch edit.
   */
  const link = useLinkCompletion({
    onWrite: ({ from, to }, insertion) => {
      editorRef.current?.replaceRange(from, to, insertion);
    },
  });

  /*
   * Leaving the editor takes the selection with it: material that is no longer
   * on screen must not stay attached to the chat.
   */
  useEffect(() => {
    if (!isEditing) {
      setSelection(null);
    }
  }, [isEditing]);

  const chatContext = useMemo<readonly ChatContextItem[]>(() => {
    const text = selection === null ? '' : draft.slice(selection.from, selection.to).trim();
    if (text === '') {
      return [];
    }

    return [
      {
        id: `entry-selection:${entry.id}:${selection?.from}:${selection?.to}`,
        label: `选中的 ${text.split('\n').length} 行`,
        size: text.replace(/\s/gu, '').length,
        sources: [
          {
            reference: journalReference(entry.id),
            label: `${entryLabel} · 选中的一段`,
            day: entry.day,
            text,
          },
        ],
      },
    ];
  }, [draft, selection, entry.id, entry.day, entryLabel]);

  useDeclareChatContext(chatContext);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isRelatedOpen, setIsRelatedOpen] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied'>('idle');
  /** Timer that puts the "copied" label back, so unmounting can cancel it. */
  const copyReset = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      window.clearTimeout(copyReset.current);
    },
    [],
  );
  const speech = useTranscribe();

  /**
   * Draws an attachment the entry links to (`F-CI-002`, `F-CI-005`).
   *
   * One function for both surfaces: the entry being read and the entry being
   * edited show the same screenshot, the same player and the same transcript,
   * because they are the same file.
   *
   * @param path - Workspace-relative attachment path.
   * @param label - The name the link carried, when it carried one.
   * @returns The media, or a player for a recording.
   */
  const renderAttachment = (path: string, label: string | null) => (
    <AttachmentMedia
      path={path}
      label={label}
      captions={transcriptIn(entry.content, path)}
      onTranscribe={(target) => {
        void transcribeRecording(target);
      }}
      isTranscribing={speech.isRunning}
    />
  );

  /**
   * Writes the edited text back.
   * @param text - Content to save, taken from the editor itself.
   */
  const commit = async (text: string) => {
    if (text.trim() === '') {
      return;
    }
    await onSave(entryRef, text);
    setIsEditing(false);
  };

  /**
   * The part of this record the user has highlighted, if any.
   *
   * A promotion can be about the whole record or about one sentence inside it
   * (`F-CI-001` AC3). Only a selection **inside this card** counts: a selection
   * somewhere else on the page belongs to whatever it is on, and carrying it
   * into this menu would promote the wrong words.
   *
   * @returns The selected text, or `null` when nothing here is selected.
   */
  const selectedText = (): string | null => {
    const selection = window.getSelection?.();
    const text = selection?.toString().trim() ?? '';
    if (text === '' || selection === null || selection === undefined) {
      return null;
    }
    const anchor = selection.anchorNode;
    return anchor !== null && rootRef.current?.contains(anchor) === true ? text : null;
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(journalReference(entry.id));
      setCopyState('copied');
      /*
       * Remembered so it can be cancelled when the card goes: a timer that
       * fires after the component is gone writes state nothing is watching,
       * which is a warning in a test and nothing at all in a browser — but the
       * warning is about a real leak, so it is cleared either way.
       */
      window.clearTimeout(copyReset.current);
      copyReset.current = window.setTimeout(() => setCopyState('idle'), 2000);
    } catch {
      // Clipboard access can be denied; the reference is still stable.
    }
  };

  /**
   * Turns a recording into text the entry can be searched for (`F-CI-005`).
   *
   * The write goes through the same save as any edit, so a transcript is
   * undoable exactly like something the user typed.
   */
  const transcribeRecording = async (path: string) => {
    const text = await speech.transcribe(path);
    if (text === null) {
      return;
    }
    await onSave(entryRef, appendTranscript(entry.content, path, text));
  };

  /*
   * A link can point at an entry that is far down the waterfall, so arriving at
   * one means bringing it into view. `scrollIntoView` is absent under jsdom and
   * optional for older browsers, hence the guard.
   */
  useEffect(() => {
    if (!isHighlighted) {
      return;
    }
    rootRef.current?.scrollIntoView?.({ block: 'center' });
  }, [isHighlighted]);

  /**
   * Adds an accepted tag to the entry's first line.
   *
   * The first line becomes the file's headline, which is where a tag belongs in
   * Org — and it is the line a reader sees first.
   *
   * @param tag - Tag name to add.
   */
  const acceptTag = async (tag: string) => {
    const [firstLine = '', ...rest] = entry.content.split('\n');
    const tagged = firstLine === '' ? `#${tag}` : `${firstLine} #${tag}`;
    await onSave(entryRef, [tagged, ...rest].join('\n'));
    onTagAccepted?.(entryRef, tag);
  };

  /**
   * Everything this card can do, in one list.
   *
   * Built here rather than inline in the markup so the menu is data: a caller
   * that provides no handlers simply offers fewer rows, and no row has to be
   * written twice.
   */
  const actions: readonly OverflowMenuItem[] = [
    {
      id: 'edit',
      label: '编辑',
      onSelect: () => {
        setDraft(entry.content);
        setIsEditing(true);
      },
    },
    ...(onPromote === undefined
      ? []
      : [
          {
            id: 'promote',
            label: '提升…',
            onSelect: () => onPromote(entryRef, selectedText()),
          },
        ]),
    ...(onSaveAsTemplate === undefined
      ? []
      : [
          {
            id: 'save-as-template',
            label: '存为模板',
            onSelect: () => onSaveAsTemplate(entryRef),
          },
        ]),
    ...(onPolish === undefined
      ? []
      : [
          {
            id: 'polish',
            label: isPolishing ? '润色中…' : 'AI 润色',
            disabled: isPolishing,
            onSelect: () => onPolish(entryRef),
          },
        ]),
    ...(onSuggestTags === undefined
      ? []
      : [
          {
            id: 'suggest-tags',
            label: isSuggesting ? '分析中…' : '建议标签',
            disabled: isSuggesting,
            onSelect: () => onSuggestTags(entryRef),
          },
        ]),
    ...(onConverse === undefined
      ? []
      : [{ id: 'converse', label: '与 AI 对话', onSelect: () => onConverse(entryRef) }]),
    ...(onMove === undefined
      ? []
      : [
          {
            id: 'move-up',
            label: '上移',
            onSelect: () => {
              void onMove(entryRef, 'up');
            },
          },
          {
            id: 'move-down',
            label: '下移',
            onSelect: () => {
              void onMove(entryRef, 'down');
            },
          },
        ]),
    {
      id: 'reference',
      label: copyState === 'copied' ? '已复制引用' : '复制引用',
      onSelect: () => {
        void copyLink();
      },
    },
    {
      id: 'delete',
      label: '删除',
      tone: 'danger',
      onSelect: () => setIsConfirmingDelete(true),
    },
  ];

  /*
   * While the journal is picking entries, the row is a choice and not an
   * editor: the whole reading surface chooses, and its own actions step out of
   * the way so that nothing on it can be mistaken for a second meaning.
   */
  const choose = isSelecting && onToggleSelect !== undefined;

  return (
    <div
      ref={rootRef}
      {...entryAnchor}
      data-highlighted={isHighlighted ? 'true' : undefined}
      data-entry-surface="stream"
      data-journal-entry
      /*
       * An entry is a moment in a continuous stream, not a card. The time rail,
       * dashed track and node give it a place; whitespace gives it room; the
       * text remains part of the same reading surface as the entries around it.
       * A fill appears only for selection or a link destination, never as the
       * default container.
       */
      /*
       * The band reaches the stream's own gutters, not the text's: hover and
       * selection are a stretch of the page rather than a rectangle around a
       * paragraph (`docs/design-system.md` §2). Negative margin plus matching
       * padding moves the background out and leaves the text where it was.
       */
      className={`group relative grid grid-cols-1 gap-0 transition-colors sm:-mx-[var(--app-page-gutter)] sm:grid-cols-[54px_minmax(0,1fr)] sm:gap-4 sm:px-[var(--app-page-gutter)] ${
        isSelected ? 'bg-brand-primary/5' : 'hover:bg-bg-ui/40'
      } ${isHighlighted ? 'bg-brand-primary/10' : ''}`}
    >
      <time
        dateTime={entry.createdAt}
        aria-label={entryLabel}
        data-entry-time
        className="mt-[-3px] hidden w-fit justify-self-start self-start rounded-full border border-dashed border-border-default px-1.5 py-1 font-mono text-caption leading-none tabular-nums text-text-secondary sm:inline-flex"
      >
        {formatTimeOfDay(entry.createdAt)}
      </time>
      <div
        data-entry-track
        /*
         * Four pixels, not ten (`ADR-0273`): one day is one passage, so its
         * records sit nearly on top of each other, and the day break — 20px and
         * a heading — is what says the page has moved on.
         */
        className="relative min-w-0 border-l border-dashed border-border-default pb-1 pl-4 sm:pl-4"
      >
        <span
          aria-hidden="true"
          data-entry-node
          className={`absolute -left-[3px] top-2 size-1.5 rounded-full ring-4 ring-bg-content transition-colors ${
            isSelected || isHighlighted ? 'bg-brand-primary' : 'bg-text-disabled'
          }`}
        />
        <time
          dateTime={entry.createdAt}
          className="mb-1.5 block text-label tabular-nums text-text-secondary sm:hidden"
        >
          {formatEntryStamp(entry.createdAt)}
        </time>
        {choose && (
          <label className="mb-2 flex min-h-6 cursor-pointer items-center gap-2 text-label text-text-secondary">
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => onToggleSelect(entryRef.entry.id)}
              aria-label={`选择这条记录：${entryLabel}`}
              data-hit-target
              className="h-3.5 w-3.5 accent-brand-primary [--hit-ring:-5px]"
            />
            {isSelected ? '已选' : '选择'}
          </label>
        )}
        {!isEditing && entryKind !== null && (
          <div
            data-entry-kind
            className="mb-1 flex items-center gap-1.5 text-caption leading-none text-text-secondary"
          >
            <span aria-hidden="true" className={`size-[5px] rounded-full ${entryKind.dot}`} />
            {entryKind.label}
          </div>
        )}
        {/*
          The entry's own size, and nothing about tags: a tag is drawn by the
          shared token map (`ORG_TOKEN_CLASSES.tag`), so it cannot be one chip in
          the stream and another in the editor (`ADR-0289`).
        */}
        <div className="min-w-0 [--text-content:14.5px] [--text-content--line-height:24px]">
        {isEditing ? (
          <div>
            <OrgEditor
              ref={editorRef}
              mode={editorMode}
              renderValues={renderValues}
              /*
               * An entry is a field in a stream, not a document anybody
               * arranges: without this the editor's margin (fold chevrons,
               * block handles) pushed the writing 28.8px right of the reading
               * it replaced (`ADR-0121`).
               */
              gutters={false}
              renderAttachment={renderAttachment}
              value={draft}
              onChange={setDraft}
              onSave={(text) => {
                setDraft(text);
                void commit(text);
              }}
              onCancel={() => {
                setDraft(entry.content);
                setIsEditing(false);
              }}
              onOpenLink={onOpenLink}
              /*
               * The same lookup the reading surface uses (`ADR-0153`): what a
               * name points at is a fact about the workspace, not about which
               * surface is drawing the link.
               */
              resolveName={notes.slugOf}
              onCaretContext={(context) => {
                // The picker wants the caret; the chat wants the selection, and
                // both come from the same report.
                link.onCaretContext(context);
                setSelection(context.selection);
              }}
              onMenuKey={link.onMenuKey}
              ariaLabel="编辑条目"
            />
            {link.menu !== null && (
              <div
                className="absolute z-20 w-full max-w-sm"
                style={{
                  top: link.menu.top ?? undefined,
                  left: link.menu.left ?? undefined,
                }}
              >
                <LinkMenu
                  scope={link.scope}
                  rows={link.rows}
                  query={link.menu.fragment.query}
                  activeIndex={link.activeIndex}
                  onSelect={link.select}
                  onHover={link.setActiveIndex}
                />
              </div>
            )}
          </div>
        ) : (
          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              if (choose) {
                onToggleSelect(entryRef.entry.id);
                return;
              }
              setDraft(entry.content);
              setIsEditing(true);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                if (choose) {
                  onToggleSelect(entryRef.entry.id);
                  return;
                }
                setDraft(entry.content);
                setIsEditing(true);
              }
            }}
            className="cursor-text"
          >
            {/*
              The stream is a reading surface too: an entry that quoted another
              file reads as that file's text, framed and read-only, and the
              entry's own lines around it keep their checkboxes (`F-OE-006` US5).
            */}
            <DocumentText
              content={entry.content}
              renderValues={renderValues}
              /*
               * The face the editor draws (`ADR-0289`): a record that changes
               * typeface and ink the moment somebody clicks into it is the page
               * moving under the hand. The entry's own size stays the stream's
               * (14.5/24, on the wrapper above).
               */
              face="document"
              onTagClick={onTagClick}
              onOpenReference={(reference, name) =>
                onOpenLink?.(
                  name === undefined
                    ? { kind: 'internal', reference }
                    : { kind: 'name', name },
                )
              }
              renderAttachment={renderAttachment}
              onToggleCheckbox={(lineIndex) => {
                void onSave(entryRef, toggleCheckboxOnLine(entry.content, lineIndex));
              }}
            />
            {speech.error !== null && (
              <p className="mt-1 text-label text-functional-error">{speech.error}</p>
            )}
          </div>
        )}

        {/*
          The conversation sits directly under the text it is about, so the
          material and the discussion never need to be held in one's head at
          once.
        */}
        {conversation !== undefined && <ConversationThread {...conversation} />}

        {/*
          Suggestions appear under the block rather than inside it: this is
          something the application noticed, not something the user wrote, and
          it must never look like part of their text.
        */}
        {isRelatedOpen && related !== undefined && related.length > 0 && (
          <ul className="mt-2 space-y-0.5 rounded-control bg-bg-ui px-3 py-2">
            {related.map((item) => (
              <li key={item.entryId}>
                <button
                  type="button"
                  onClick={() => onOpenRelated?.(item.entryId)}
                  className="flex w-full flex-wrap items-baseline gap-x-2 text-left text-small text-text-secondary hover:text-text-primary"
                >
                  <span className="text-label text-text-disabled">
                    {formatJournalDay(item.day)}
                  </span>
                  <span className="truncate">{item.headline}</span>
                  <span className="text-label text-text-disabled">{item.reason}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {/*
          Suggestions are offered, never applied. The PRD's own principle is
          that manual control and AI assistance combine — and a tag is a
          judgement about the user's own material, so it stays theirs.
        */}
        {suggestedTags !== undefined && suggestedTags.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-control bg-bg-ui px-3 py-2">
            <span className="text-label text-text-disabled">建议添加</span>
            {suggestedTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  void acceptTag(tag);
                }}
                className="rounded-full bg-bg-ui px-2 py-0.5 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
              >
                #{tag}
              </button>
            ))}
          </div>
        )}

        {/*
          A rule wrote this, and it says so (`F-IA-002` AC23). One quiet line
          naming the rule and what it added: the tags themselves are already on
          the entry, and `Cmd+Z` is the way back, so this reports rather than
          offers.
        */}
        {ruleTags !== undefined && (
          <p className="mt-2 text-label text-text-disabled" data-rule-tags={ruleTags.rules.join(',')}>
            规则「{ruleTags.rules.join('」「')}」加了{' '}
            {ruleTags.tags.map((tag) => `#${tag}`).join('、')}
          </p>
        )}
      </div>

      {/*
        The row's foot keeps the commands one deliberate step away: what is
        known about the moment sits on the left, the way into everything else on
        the right. The time rail carries the clock on a desk-width screen; a
        phone keeps the full stamp here because it has no room for the rail.

        A permanent button on every entry would turn reading into scanning a
        toolbar, so the actions still appear only on hover or focus
        (`ADR-0034`).
      */}
      <div className="mt-1.5 flex items-end justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 text-label text-text-disabled">
          <time dateTime={entry.createdAt} className="tabular-nums sm:hidden">
            {formatEntryStamp(entry.createdAt)}
          </time>
          {captureSource !== undefined && (
            <button
              type="button"
              title="打开捕捉它的来源"
              onClick={() => onOpenLink?.(classifyLink(captureSource.reference))}
              className="hover:text-text-secondary"
            >
              捕捉自 {captureSource.label}
            </button>
          )}
          {/*
            Somebody else's program suggested this line (`ADR-0036`): the
            application wrote it, the user's file holds it, and saying whose idea
            it was is the least a proposal can do. A plain span rather than a
            button: there is nowhere to go from "a plugin proposed this".
          */}
          {proposedBy !== undefined && (
            <span title="这个插件的提议，由应用写进文件">由「{proposedBy}」提的</span>
          )}
          {backlinkCount !== undefined && backlinkCount > 0 && onShowBacklinks !== undefined && (
            <button
              type="button"
              title="查看引用它的条目"
              onClick={() => onShowBacklinks(entry.id)}
              data-hit-target
              className="hover:text-text-secondary"
            >
              被引用 {backlinkCount}
            </button>
          )}
        </div>

        {/*
          The commands appear when the pointer is on the row or the focus is in
          it: a timeline is read, and a row of buttons on every entry turns
          reading into scanning a toolbar.
        */}
        <div
          data-hover-affordance
          className={`flex shrink-0 items-center gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 ${
            choose ? 'invisible' : ''
          }`}
        >
          {related !== undefined && related.length > 0 && (
            <button
              type="button"
              aria-expanded={isRelatedOpen}
              onClick={() => setIsRelatedOpen((open) => !open)}
              data-hit-target
              className="rounded-[3px] px-1.5 py-0.5 text-label text-brand-primary hover:bg-bg-ui"
            >
              相关 {related.length}
            </button>
          )}
          {isEditing ? null : isConfirmingDelete ? (
            <>
              <span className="text-label text-functional-error">删除这条？</span>
              <button
                type="button"
                onClick={() => {
                  void onDelete(entryRef);
                }}
                className="rounded-[3px] px-1.5 py-0.5 text-label font-medium text-functional-error hover:bg-bg-ui"
              >
                确认删除
              </button>
              <button
                type="button"
                onClick={() => setIsConfirmingDelete(false)}
                className="rounded-[3px] px-1.5 py-0.5 text-label text-text-secondary hover:bg-bg-ui"
              >
                取消
              </button>
            </>
          ) : (
            <OverflowMenu label="更多操作" items={actions} />
          )}
        </div>
      </div>
      </div>
    </div>
  );
};

export default JournalBlock;
