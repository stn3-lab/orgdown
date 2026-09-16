/**
 * What the chat can see (`F-IA-009`, `ADR-0026`).
 *
 * The rule the surface exists to keep is that **the user can see what will be
 * sent**: every piece of material is a chip they can read and remove, and
 * nothing is fetched behind their back. So this module is a pure function over
 * what the page already has — the route it is on, and the document it is
 * showing — and never reads the workspace itself.
 */

import { noteReference } from '@orgdown/orgdown-core';
import type { WorkspaceAnswerSource } from '@/ai/prompts/workspace-answer-prompt';

/** One thing the chat is allowed to read, as a chip. */
export interface ChatContextItem {
  /** Stable key for the chip, and for removing it. */
  readonly id: string;
  /** What the chip says, in the user's words. */
  readonly label: string;
  /** Characters of material it carries; `0` when it names a place, not text. */
  readonly size: number;
  /**
   * The documents this chip hands over, in order.
   *
   * A list rather than one document, because a chip can be a *set*: "检索结果：复盘
   * （3 条）" is three documents, and showing three chips for one act of searching
   * would make the row a wall. Empty for a chip that names a place and no text.
   */
  readonly sources: readonly WorkspaceAnswerSource[];
}

/** The pages the chat can be standing on, and what each is called. */
const PAGE_LABELS: readonly { readonly match: RegExp; readonly label: string }[] = [
  { match: /^\/notes\/[^/]+$/u, label: '一篇笔记' },
  { match: /^\/notes$/u, label: '笔记列表' },
  { match: /^\/tasks$/u, label: '待办' },
  { match: /^\/insights$/u, label: '统计' },
  { match: /^\/$/u, label: '时间线' },
];

/**
 * Names the page the user is on.
 * @param pathname - Current route path.
 * @returns The name to show on the chip.
 */
export const pageLabelOf = (pathname: string): string =>
  PAGE_LABELS.find((entry) => entry.match.test(pathname))?.label ?? '工作区';

/** The page, and whatever it is showing that the chat may read. */
export interface ChatContextInput {
  /** Current route path. */
  readonly pathname: string;
  /** The note on screen, when this route is a note. */
  readonly openNote: {
    readonly slug: string;
    readonly title: string;
    readonly body: string;
  } | null;
}

/**
 * Builds the context the dock shows and sends.
 *
 * Two chips at most: where the user is standing, and the document they are
 * looking at. A page with no document contributes only the first — the chat
 * then answers by searching, which is the same thing the search box does
 * (`F-IA-003`), and the sources it used come back with the answer.
 *
 * @param input - The route and the open note.
 * @returns The chips, in the order they are shown.
 */
export const chatContextOf = (input: ChatContextInput): readonly ChatContextItem[] => {
  const page: ChatContextItem = {
    id: 'page',
    label: `当前页面：${pageLabelOf(input.pathname)}`,
    size: 0,
    sources: [],
  };

  const note = input.openNote;
  if (note === null || note.body.trim() === '') {
    return [page];
  }

  return [
    page,
    {
      id: `note:${note.slug}`,
      label: `这篇笔记：${note.title}`,
      size: note.body.replace(/\s/gu, '').length,
      sources: [
        {
          reference: noteReference(note.slug),
          label: note.title,
          day: '',
          text: note.body,
        },
      ],
    },
  ];
};

/**
 * The material the chosen chips carry.
 *
 * Removing a chip is removing material, which is the whole point of showing
 * them: what comes back here is exactly what the user can still see.
 *
 * @param items - The chips that are still attached.
 * @returns The documents to send, in the order they are shown.
 */
export const contextSources = (
  items: readonly ChatContextItem[],
): readonly WorkspaceAnswerSource[] => items.flatMap((item) => item.sources);
