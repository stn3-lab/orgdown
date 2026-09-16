import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { appendJournalEntry, createJournalEntry, resolveJournalBucket } from '@orgdown/orgdown-core';
import { createMemoryStorage, type StoragePort } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import { SettingsDialogProvider } from '@/features/journal-settings/store/SettingsDialogProvider';
import JournalPage from './JournalPage';

/**
 * Opens an entry's overflow menu.
 *
 * Commands live one deliberate step away, the way the card's footer is meant to
 * read; the test walks the same path a person does.
 *
 * @param user - User event handle.
 * @param index - Which entry, when the page holds several.
 */
const openEntryActions = async (user: UserEvent, index = 0): Promise<void> => {
  const triggers = await screen.findAllByRole('button', { name: '更多操作' });
  await user.click(triggers[index]);
};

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

/** Path of the seeded bucket. */
const BUCKET_PATH = resolveJournalBucket(new Date(2026, 0, 5), 'weekly').path;

/**
 * Seeds a workspace with one entry, and answers the agent bridge.
 * @param answer - What the agent should reply with.
 * @param content - The entry's text; defaults to an untagged capture.
 * @returns The seeded storage.
 */
const seed = (answer: string, content = '读完《人月神话》'): StoragePort => {
  const bucket = resolveJournalBucket(new Date(2026, 0, 5), 'weekly');
  const draft = createJournalEntry(content, {
    id: 'entry-1',
    now: new Date(2026, 0, 5, 9, 15).toISOString(),
  });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }

  const storage = createMemoryStorage({ [BUCKET_PATH]: appendJournalEntry('', draft, bucket) });
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };

  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ text: answer, agent: 'codex' }),
    })),
  );

  return storage;
};

/**
 * Answers the agent bridge with a canned reply.
 * @param body - JSON payload.
 * @param ok - Whether the bridge accepted the request.
 */
const stubBridge = (body: unknown, ok = true): void => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok,
      status: ok ? 200 : 503,
      text: async () => JSON.stringify(body),
    })),
  );
};

/**
 * Points the page at an empty workspace.
 * @param suggestTagsOnCapture - Whether the workspace asks for suggestions.
 */
const useEmptyWorkspace = (suggestTagsOnCapture: boolean): void => {
  workspaceRef.current = {
    storage: createMemoryStorage(),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly', suggestTagsOnCapture },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

/**
 * Captures an entry through the composer.
 * @param content - Text to capture.
 * @returns The user event handle.
 */
const capture = async (content: string) => {
  const user = userEvent.setup();
  const composer = await screen.findByLabelText('写点什么');
  await user.click(composer);
  await user.type(composer, content);
  await user.keyboard('{Enter}');
  await waitFor(() => expect(screen.getByText(content)).toBeInTheDocument());
  return user;
};

/**
 * Adds settings to the workspace a test seeded.
 *
 * The seam the quiet pass is tested through: the switch is a workspace setting,
 * and a test that wants the unattended pass has to say so the way the file would.
 *
 * @param settings - The settings to merge in.
 */
const withSettings = (settings: Partial<Workspace['settings']>): void => {
  const current = workspaceRef.current;
  if (current === null) {
    throw new Error('Seed a workspace before adding settings.');
  }
  workspaceRef.current = { ...current, settings: { ...current.settings, ...settings } };
};

const renderPage = () =>
  render(
    <CommandProvider>
      <SettingsDialogProvider>
        <MemoryRouter>
          <JournalPage />
        </MemoryRouter>
      </SettingsDialogProvider>
    </CommandProvider>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('tag suggestions', () => {
  it('writes only the tag the user accepts', async () => {
    const user = userEvent.setup();
    const storage = seed('["工作","阅读"]');
    renderPage();

    await openEntryActions(user);
    await user.click(screen.getByRole('menuitem', { name: '建议标签' }));

    // Both are offered; neither is applied.
    const chip = await screen.findByRole('button', { name: '#工作' });
    expect(screen.getByRole('button', { name: '#阅读' })).toBeInTheDocument();
    await expect(storage.readText(BUCKET_PATH)).resolves.not.toContain('#工作');

    await user.click(chip);

    await waitFor(async () => {
      await expect(storage.readText(BUCKET_PATH)).resolves.toContain('#工作');
    });
    // The one not chosen stays out of the user's material.
    await expect(storage.readText(BUCKET_PATH)).resolves.not.toContain('#阅读');
  });

  it('does not offer a tag the entry already carries', async () => {
    const user = userEvent.setup();
    // The agent repeats a tag the user already used.
    seed('["工作"]', '读完《人月神话》 #工作');
    renderPage();

    await openEntryActions(user);
    await user.click(screen.getByRole('menuitem', { name: '建议标签' }));

    // Saying "you already have this" is not a suggestion, so no chips appear.
    await waitFor(() => {
      expect(screen.queryByText('建议添加')).not.toBeInTheDocument();
    });
  });

  it('offers tags as soon as the entry lands, when the workspace asks for it', async () => {
    useEmptyWorkspace(true);
    stubBridge({ text: '["工作"]', agent: 'codex' });
    renderPage();

    await capture('写周报');

    // Nobody pressed 建议标签: the entry landed first, the suggestion followed.
    expect(await screen.findByRole('button', { name: '#工作' })).toBeInTheDocument();
  });

  it('stays quiet unless the workspace asks for it', async () => {
    useEmptyWorkspace(false);
    stubBridge({ text: '["工作"]', agent: 'codex' });
    renderPage();

    await capture('写周报');

    // Unattended intelligence is asked for, never assumed.
    expect(screen.queryByText('建议添加')).not.toBeInTheDocument();
  });

  it('does not turn a failed background suggestion into a message', async () => {
    useEmptyWorkspace(true);
    stubBridge({ error: 'No local agent configured for "codex".' }, false);
    renderPage();

    await capture('写周报');

    // The capture succeeded, so nothing about it should look broken.
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByText('建议添加')).not.toBeInTheDocument();
  });

  /*
   * The unattended half (`D3`, `ADR-0158`): the application asks on its own while
   * it is open, and what it learns is kept beside the workspace rather than in
   * the page it happened to appear in.
   */
  describe('空闲时慢慢补标签', () => {
    it('asks by itself for entries nobody has asked about', async () => {
      const storage = seed('["工作"]');
      // The quiet switch, and nothing about captures.
      withSettings({ quietSuggestions: true });
      renderPage();

      // Nobody pressed anything: the pass runs when the page is ready.
      expect(await screen.findByRole('button', { name: '#工作' })).toBeInTheDocument();

      // And the answer is remembered beside the workspace, not in the page.
      await waitFor(async () => {
        const stored = await storage.readText('.orgdown/suggestions.json');
        expect(stored).toContain('"工作"');
      });
      await expect(storage.readText(BUCKET_PATH)).resolves.not.toContain('#工作');
    });

    it('does not ask again for an entry the file already remembers', async () => {
      const storage = seed('["工作"]');
      withSettings({ quietSuggestions: true });
      const fetchMock = vi.mocked(fetch);
      fetchMock.mockClear();
      await storage.writeText(
        '.orgdown/suggestions.json',
        JSON.stringify({
          version: 1,
          entries: { 'entry-1': { tags: ['阅读'], at: new Date().toISOString() } },
        }),
      );

      renderPage();

      // The remembered suggestion is on screen — that is the memory working —
      // and the agent was not asked about this entry again.
      expect(await screen.findByRole('button', { name: '#阅读' })).toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('stays quiet unless the workspace asks for the unattended pass', async () => {
      seed('["工作"]');
      // The capture switch is on; the quiet one is not.
      withSettings({ suggestTagsOnCapture: true });
      renderPage();

      await screen.findByLabelText('写点什么');
      expect(screen.queryByRole('button', { name: '#工作' })).not.toBeInTheDocument();
    });
  });
});
