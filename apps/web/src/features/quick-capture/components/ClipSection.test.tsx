import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CLIP_TOKEN_FILE } from '../model/clip-bookmarklet';
import ClipSection from './ClipSection';

/**
 * Where the token and the bookmarklet come from (`ADR-0249`).
 *
 * The bridge refuses everybody until the token exists, so this section is the
 * difference between a route and a feature — and the two things worth measuring
 * are that the token it writes is the one the bookmarklet carries, and that
 * replacing it really does replace it.
 */

const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));

vi.mock('@/app/providers/workspace-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/providers/workspace-context')>();
  return {
    ...actual,
    useWorkspace: () => {
      if (workspaceRef.current === null) {
        throw new Error('Test must seed a workspace before rendering.');
      }
      return workspaceRef.current;
    },
  };
});

const seed = (files: Readonly<Record<string, string>> = {}): ReturnType<typeof createMemoryStorage> => {
  const storage = createMemoryStorage(files);
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
  return storage;
};

describe('the clip section', () => {
  it('offers to make a bookmark when there is no token yet', async () => {
    seed();
    render(<ClipSection />);

    expect(await screen.findByText('还没有剪藏书签。')).toBeInTheDocument();
    expect(screen.queryByLabelText('剪藏书签')).not.toBeInTheDocument();
  });

  it('writes a token and shows the bookmarklet that carries it', async () => {
    const storage = seed();
    render(<ClipSection />);

    await userEvent.click(await screen.findByRole('button', { name: '生成剪藏书签' }));

    const written = (await storage.readText(CLIP_TOKEN_FILE))?.trim() ?? '';
    expect(written).toMatch(/^[0-9a-f]{32}$/u);

    const field = await screen.findByLabelText('剪藏书签');
    const bookmarklet = (field as HTMLTextAreaElement).value;
    expect(bookmarklet.startsWith('javascript:')).toBe(true);
    // The address it posts to is this application's own origin, and the token is
    // the one in the workspace: those two facts are the whole link.
    expect(bookmarklet).toContain(`${window.location.origin}/clip`);
    expect(bookmarklet).toContain(written);
    expect(screen.getByRole('button', { name: '复制这个书签' })).toBeInTheDocument();
  });

  it('replaces the token, which is how a shared bookmark stops working', async () => {
    const storage = seed({ [CLIP_TOKEN_FILE]: `${'b'.repeat(32)}\n` });
    render(<ClipSection />);

    const before = await screen.findByLabelText('剪藏书签');
    expect((before as HTMLTextAreaElement).value).toContain('b'.repeat(32));

    await userEvent.click(screen.getByRole('button', { name: /换一个/u }));

    await waitFor(async () => {
      const after = (await storage.readText(CLIP_TOKEN_FILE))?.trim() ?? '';
      expect(after).toMatch(/^[0-9a-f]{32}$/u);
      expect(after).not.toBe('b'.repeat(32));
    });
    const shown = (await screen.findByLabelText('剪藏书签')) as HTMLTextAreaElement;
    await waitFor(() => {
      expect(shown.value).not.toContain('b'.repeat(32));
    });
  });
});
