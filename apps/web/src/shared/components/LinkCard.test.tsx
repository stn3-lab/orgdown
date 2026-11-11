import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WorkspaceContext, type Workspace } from '@/app/providers/workspace-context';
import { createMemoryStorage } from '@/shared/lib/storage';
import { LINK_CARDS_FILE } from '@/shared/lib/link-cards/link-card-memory';
import OrgText from './OrgText';

/** A workspace whose only interesting property is what it already remembers. */
const workspaceWith = (files: Record<string, string> = {}): Workspace => ({
  storage: createMemoryStorage(files),
  status: 'memory',
  isSovereign: false,
  canConnectDirectory: false,
  settings: { journalGranularity: 'weekly', preferredAgent: null },
  connectDirectory: async () => false,
  updateSettings: async () => undefined,
});

/** Renders a document inside the workspace that would remember its cards. */
const renderIn = (workspace: Workspace, content: string): void => {
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <WorkspaceContext.Provider value={workspace}>{children}</WorkspaceContext.Provider>
  );
  render(<OrgText content={content} />, { wrapper });
};

/** Answers the bridge's title endpoint with one page. */
const stubTitle = (status: number, body: unknown) => {
  const fetchMock = vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a link card is asked for', () => {
  it('fetches nothing until the reader asks', async () => {
    const fetchMock = stubTitle(200, { title: '一篇报道', host: 'example.com' });
    renderIn(workspaceWith(), '看 [[https://example.com/a][这篇]] 说了什么');

    // The whole rule (`ADR-0217` §1): opening a note must not tell every site in
    // it that it was opened.
    expect(screen.getByRole('link', { name: '这篇' })).toHaveClass(
      'min-w-0',
      '[overflow-wrap:anywhere]',
    );
    expect(screen.getByRole('link', { name: '这篇' }).parentElement).toHaveClass(
      'max-w-full',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks once and draws the title when the reader presses', async () => {
    const fetchMock = stubTitle(200, { title: '一篇报道', host: 'example.com' });
    renderIn(workspaceWith(), '看 [[https://example.com/a][这篇]] 说了什么');

    await userEvent.click(screen.getByRole('button', { name: '取标题：这篇' }));

    await waitFor(() => {
      expect(screen.getByText('一篇报道')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = fetchMock.mock.calls[0] as unknown as [string, { readonly body: string }];
    expect(call[0]).toBe('/links/title');
    expect(JSON.parse(call[1].body)).toEqual({ url: 'https://example.com/a' });
    // The link is still the link the document wrote, with its own description.
    expect(screen.getByRole('link', { name: '这篇' })).toHaveAttribute('href', 'https://example.com/a');
    // And the button is gone: there is nothing left to ask.
    expect(screen.queryByRole('button', { name: /取标题/ })).not.toBeInTheDocument();
  });

  it('reads the memory before the network', async () => {
    const fetchMock = stubTitle(200, { title: '不该被问到', host: 'example.com' });
    renderIn(
      workspaceWith({
        [LINK_CARDS_FILE]: JSON.stringify({
          version: 1,
          entries: {
            'https://example.com/a': { title: '早就读过', at: '2026-09-16T00:00:00.000Z' },
          },
        }),
      }),
      '看 [[https://example.com/a][这篇]] 说了什么',
    );

    await userEvent.click(screen.getByRole('button', { name: '取标题：这篇' }));

    await waitFor(() => {
      expect(screen.getByText('早就读过')).toBeInTheDocument();
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('draws a bare address as a link that can be asked about too', async () => {
    const fetchMock = stubTitle(200, { title: '一篇报道', host: 'example.com' });
    renderIn(workspaceWith(), '见 https://example.com/a 那篇');

    await userEvent.click(screen.getByRole('button', { name: '取标题：https://example.com/a' }));

    await waitFor(() => {
      expect(screen.getByText('一篇报道')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('says what happened when there is no title, and leaves the link alone', async () => {
    stubTitle(200, { title: null, host: 'example.com', error: '那个页面没有标题。' });
    renderIn(workspaceWith(), '看 [[https://example.com/a][这篇]] 说了什么');

    await userEvent.click(screen.getByRole('button', { name: '取标题：这篇' }));

    await waitFor(() => {
      expect(screen.getByText('那个页面没有标题。')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: '这篇' })).toHaveAttribute('href', 'https://example.com/a');
    // Asking again is the reader's to do, so the button stays.
    expect(screen.getByRole('button', { name: '取标题：这篇' })).toBeInTheDocument();
  });

  it('offers nothing to ask on a link that is not a page', () => {
    const fetchMock = stubTitle(200, { title: '不该被问到', host: 'example.com' });
    renderIn(workspaceWith(), '写 [[mailto:someone@example.com][一封信]] 给他');

    expect(screen.getByRole('link', { name: '一封信' })).toHaveAttribute(
      'href',
      'mailto:someone@example.com',
    );
    // A `mailto:` has nothing on the other end to read a title from (`ADR-0217` §1).
    expect(screen.queryByRole('button', { name: /取标题/ })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
