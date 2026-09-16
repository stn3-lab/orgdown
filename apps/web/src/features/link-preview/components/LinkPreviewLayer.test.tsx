import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { createJournalRepository } from '@/entities/journal-entry/api/journal-repository';
import LinkPreviewLayer from './LinkPreviewLayer';

const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));

vi.mock('@/app/providers/workspace-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/providers/workspace-context')>();
  return {
    ...actual,
    useWorkspace: () => {
      if (workspaceRef.current === null) {
        throw new Error('Test must set a workspace before rendering.');
      }
      return workspaceRef.current;
    },
  };
});

/**
 * A workspace with one note and one journal entry to be previewed.
 *
 * The entry is *captured* rather than written into the fixture by hand: the
 * identifier a reference uses is the file's own `:ID:`, and a test that guessed
 * it would be testing the guess.
 *
 * @returns The identifier of the entry that was captured.
 */
const seed = async (): Promise<string> => {
  const storage = createMemoryStorage({
    'notes/reading-notes.org': '#+TITLE: 阅读笔记\n\n* 摘要\n这本书值得重读。\n',
    /*
     * A note whose body *is* a quotation: the preview has to answer with what
     * the other file holds, not with the line that asked for it (`F-OE-006` US5).
     */
    'notes/quotes.org': '#+TITLE: 引用的一篇\n\n#+INCLUDE: "notes/reading-notes.org::* 摘要"\n',
  });
  const journal = createJournalRepository(storage, 'weekly', {
    now: () => new Date(2026, 8, 14, 9, 12).toISOString(),
  });
  const captured = await journal.capture('复盘：这次准时了\n第二行才是正文');
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
  return captured?.id ?? '';
};

/** The layer, wrapped in what it reads: routes and a workspace. */
const renderLayer = (children: React.ReactNode) =>
  render(
    <MemoryRouter>
      {children}
      <LinkPreviewLayer />
    </MemoryRouter>,
  );

/** A link as a surface draws one: the attribute is the whole contract. */
const Link = ({
  reference,
  label,
  inEditor = false,
}: {
  readonly reference: string;
  readonly label: string;
  readonly inEditor?: boolean;
}) => (
  <p {...(inEditor ? { 'data-org-surface': 'editor' } : {})}>
    <button type="button" data-org-link={reference}>
      {label}
    </button>
  </p>
);

/*
 * `fireEvent`, not `new PointerEvent`: jsdom has no pointer events at all, and
 * the testing library builds the closest thing it can while still delivering the
 * properties the layer reads (`relatedTarget`, the modifier keys).
 */

/** Points the mouse at an element, the way a browser reports a hover. */
const hover = (element: Element, init: Record<string, unknown> = {}): void => {
  fireEvent.pointerOver(element, init);
};

/** Points the mouse somewhere else, with the same event a browser sends. */
const leave = (element: Element, related: Element | null = null): void => {
  fireEvent.pointerOut(element, { relatedTarget: related });
};

afterEach(() => {
  workspaceRef.current = null;
  vi.useRealTimers();
});

describe('LinkPreviewLayer', () => {
  it('shows what a link points at, after the pointer has rested on it', async () => {
    await seed();
    renderLayer(<Link reference="orgdown://note/reading-notes" label="阅读笔记" />);

    hover(screen.getByRole('button', { name: '阅读笔记' }));

    // A preview is a decision, not a twitch: it waits before it appears.
    expect(screen.queryByText('这本书值得重读。')).toBeNull();
    expect(await screen.findByText('这本书值得重读。')).toBeInTheDocument();
    // The heading's stars are hidden here too: the preview is the reading
    // surface, not a second renderer (`ADR-0056`).
    expect(screen.getByText('摘要')).toBeInTheDocument();
    expect(screen.getByText('笔记')).toBeInTheDocument();
  });

  it('shows the passage a note quotes, not the line that quotes it', async () => {
    await seed();
    renderLayer(<Link reference="orgdown://note/quotes" label="引用的一篇" />);

    hover(screen.getByRole('button', { name: '引用的一篇' }));

    expect(await screen.findByText('这本书值得重读。')).toBeInTheDocument();
    // The directive is the file, not the writing: an excerpt made of it answers
    // "is this the thing I want?" with nothing.
    expect(screen.queryByText(/#\+INCLUDE/u)).toBeNull();
  });

  it('says which day an entry was written on', async () => {
    const entryId = await seed();
    renderLayer(<Link reference={`orgdown://journal/${entryId}`} label="复盘" />);

    hover(screen.getByRole('button', { name: '复盘' }));

    expect(await screen.findByText('日记 · 2026-09-14')).toBeInTheDocument();
    expect(screen.getByText('复盘：这次准时了')).toBeInTheDocument();
    // The title's own line is not repeated inside the card.
    expect(screen.getByText('第二行才是正文')).toBeInTheDocument();
  });

  it('waits for the modifier while the pointer is over a link in the editor', async () => {
    await seed();
    renderLayer(
      <Link reference="orgdown://note/reading-notes" label="阅读笔记" inEditor />,
    );
    const link = screen.getByRole('button', { name: '阅读笔记' });

    hover(link);
    await waitFor(() => expect(screen.queryByText('这本书值得重读。')).toBeNull());

    // Holding the modifier after arriving is the same request (R39).
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Meta', metaKey: true }));
    });
    expect(await screen.findByText('这本书值得重读。')).toBeInTheDocument();

    // Letting go means the user stopped asking.
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Meta' }));
    });
    await waitFor(() => expect(screen.queryByText('这本书值得重读。')).toBeNull());
  });

  it('puts the card away when the pointer leaves the link', async () => {
    await seed();
    renderLayer(<Link reference="orgdown://note/reading-notes" label="阅读笔记" />);
    const link = screen.getByRole('button', { name: '阅读笔记' });

    hover(link);
    expect(await screen.findByText('这本书值得重读。')).toBeInTheDocument();

    leave(link);
    await waitFor(() => expect(screen.queryByText('这本书值得重读。')).toBeNull());
  });

  it('keeps the card while the pointer travels into it', async () => {
    await seed();
    renderLayer(<Link reference="orgdown://note/reading-notes" label="阅读笔记" />);
    const link = screen.getByRole('button', { name: '阅读笔记' });

    hover(link);
    const card = await waitFor(() => {
      const found = document.querySelector('[data-org-preview]');
      expect(found).not.toBeNull();
      return found as Element;
    });

    // Leaving the link *towards the card* is not leaving the preview.
    leave(link, card);
    hover(card);
    await waitFor(() => expect(screen.getByText('这本书值得重读。')).toBeInTheDocument());
  });

  it('shows nothing for a reference to a document that is gone', async () => {
    await seed();
    renderLayer(<Link reference="orgdown://note/deleted" label="删掉的笔记" />);

    hover(screen.getByRole('button', { name: '删掉的笔记' }));

    // A stale link is a fact about somebody's workspace, not an error to report.
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(document.querySelector('[data-org-preview]')).toBeNull();
  });
});
