import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  appendJournalEntry,
  createJournalEntry,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { MemoryRouter } from 'react-router-dom';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import type { PluginInfo } from '@/shared/api/plugin-bridge';
import { CommandProvider } from '@/features/commands';
import { SettingsDialogProvider } from '@/features/journal-settings/store/SettingsDialogProvider';
import JournalPage from './JournalPage';

/*
 * A card whose line somebody else's program suggested (`ADR-0161`): the file
 * holds the plugin's **id**, and what a person reads is the plugin's **name**
 * while it is installed. This file seeds one such entry and reads the card
 * twice — with the plugin installed, and after it is gone.
 */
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

/** The installed plugins, as the page reads them. */
const installed = vi.hoisted(() => ({ current: [] as readonly PluginInfo[] }));

vi.mock('@/features/plugins/store/plugin-store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/plugins/store/plugin-store')>();
  return {
    ...actual,
    usePluginStore: () => ({ status: 'ready', plugins: installed.current, runs: [] }),
  };
});

/** One plugin, as the bridge describes it. */
const plugin = (overrides: Partial<PluginInfo> = {}): PluginInfo => ({
  id: 'word-count',
  name: '字数统计',
  version: '1.0.0',
  description: '',
  permissions: ['workspace:read'],
  triggers: ['capture'],
  enabled: true,
  config: {},
  configFile: '.orgdown/plugins/word-count/config.json',
  schedule: null,
  lastRun: null,
  engines: null,
  compatible: true,
  ...overrides,
});

/**
 * Seeds one entry the application wrote on a plugin's behalf.
 *
 * @returns The storage the page reads.
 */
const seed = (): Workspace['storage'] => {
  const at = new Date(2026, 8, 7, 9, 15);
  const bucket = resolveJournalBucket(at, 'weekly');
  const draft = createJournalEntry('把昨天那篇也读一遍', {
    id: 'entry-1',
    now: at.toISOString(),
    proposedBy: 'word-count',
  });
  if (draft === null) {
    throw new Error('Fixture entry must not be empty.');
  }

  const storage = createMemoryStorage({ [bucket.path]: appendJournalEntry('', draft, bucket) });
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

const renderPage = () =>
  render(
    <CommandProvider>
      <SettingsDialogProvider>
        <MemoryRouter initialEntries={['/?q=in%3Ajournal']}>
          <JournalPage />
        </MemoryRouter>
      </SettingsDialogProvider>
    </CommandProvider>,
  );

describe('an entry that remembers which plugin proposed it', () => {
  it('names the plugin while it is installed', async () => {
    installed.current = [plugin()];
    seed();
    renderPage();

    await screen.findByText(/把昨天那篇也读一遍/);

    // The name, not the id: the id is what the file needs, and the name is what
    // a person recognises.
    expect(await screen.findByText('由「字数统计」提的')).toBeInTheDocument();
  });

  it('falls back to the id once the plugin is gone', async () => {
    /*
     * An uninstalled plugin's name is a name this application cannot know, and
     * the file's fact is still there. Saying the id is better than saying
     * nothing (`ADR-0161`).
     */
    installed.current = [];
    seed();
    renderPage();

    await screen.findByText(/把昨天那篇也读一遍/);

    expect(await screen.findByText('由「word-count」提的')).toBeInTheDocument();
  });
});
