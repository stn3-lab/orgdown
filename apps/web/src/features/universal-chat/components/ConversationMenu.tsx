import { useState } from 'react';
import { Check, MessageSquarePlus, Pencil } from 'lucide-react';
import OverflowMenu, { type OverflowMenuItem } from '@/shared/components/OverflowMenu';
import type { ChatConversations } from '../hooks/use-chat-conversations';
import { NEW_CONVERSATION_NAME } from '../model/chat-transcript';

/** How much of a name the trigger shows. */
const TRIGGER_LIMIT = 16;

interface ConversationMenuProps {
  /** The conversations, and the one that is open. */
  readonly conversations: ChatConversations;
}

/**
 * Which conversation the chat is holding, and how to move between them
 * (`F-IA-009`, `ADR-0040`).
 *
 * One control on both surfaces, because it is one question — "which
 * conversation is this box writing into" — and two controls would eventually
 * answer it differently. The list is the list of files; picking one opens it,
 * and 「新对话」 starts one that has never been written, so nothing anybody said
 * before is at stake.
 *
 * @param props - Component props.
 * @returns The rendered control.
 */
const ConversationMenu = ({ conversations }: ConversationMenuProps) => {
  const [isNaming, setIsNaming] = useState(false);
  const [draft, setDraft] = useState('');

  const current = conversations.conversations.find((one) => one.id === conversations.currentId);
  const label = current?.name ?? NEW_CONVERSATION_NAME;

  const items: OverflowMenuItem[] = [
    {
      id: 'new',
      label: '新对话',
      icon: <MessageSquarePlus size={13} aria-hidden="true" />,
      onSelect: () => {
        conversations.create();
        setIsNaming(false);
      },
    },
    ...(current === undefined
      ? []
      : [
          {
            id: 'rename',
            label: '重命名…',
            icon: <Pencil size={13} aria-hidden="true" />,
            onSelect: () => {
              setDraft(current.name);
              setIsNaming(true);
            },
          },
        ]),
    ...conversations.conversations.map((conversation) => ({
      id: conversation.id,
      label: conversation.name,
      // A tick rather than a word: the list is scanned, and the open one is a
      // position in it.
      icon:
        conversation.id === conversations.currentId ? (
          <Check size={13} aria-hidden="true" />
        ) : undefined,
      onSelect: () => conversations.open(conversation.id),
    })),
  ];

  if (isNaming && conversations.currentId !== null) {
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void conversations.rename(conversations.currentId as string, draft);
          setIsNaming(false);
        }}
        className="flex min-w-0 items-center gap-1"
      >
        <input
          aria-label="会话名称"
          value={draft}
          // Focused when the field appears rather than by `autoFocus`, which
          // steals focus from whatever the user was doing before the menu opened.
          ref={(field) => field?.focus()}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setIsNaming(false);
            }
          }}
          className="min-w-0 flex-1 rounded-control border border-border-default bg-bg-subtle px-2 py-0.5 text-label text-text-primary outline-none focus:border-brand-primary"
        />
        <button
          type="submit"
          className="shrink-0 rounded-full px-2 py-0.5 text-label text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
        >
          保存
        </button>
      </form>
    );
  }

  return (
    <OverflowMenu
      label={`会话：${label}`}
      items={items}
      icon={
        <span className="flex max-w-[10rem] items-center gap-1 truncate text-label">
          {label.length <= TRIGGER_LIMIT ? label : `${label.slice(0, TRIGGER_LIMIT - 1)}…`}
        </span>
      }
    />
  );
};

export default ConversationMenu;
