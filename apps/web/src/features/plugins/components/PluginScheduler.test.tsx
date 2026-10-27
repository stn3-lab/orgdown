import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { appPluginStore } from '../store/plugin-store';
import PluginScheduler from './PluginScheduler';

/*
 * The scheduled path, with the application's own writers (`ADR-0136`, `ADR-0150`).
 *
 * The loop test next door hands `runScheduleLoop` fakes, so it can prove the
 * *order* of what happens and nothing about what lands where. This one drives
 * the component the shell mounts, with the real outcome target over a real
 * carrier, because the thing being asked is exactly the join between the two:
 * a scheduled plugin that creates a file must also be **remembered as having
 * produced it**, or the next scheduled run cannot refresh it.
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

/** One installed plugin that asks to be woken every day. */
const PLUGIN = {
  id: 'page-mirror',
  name: '网页镜像',
  version: '1.0.0',
  description: '',
  permissions: ['workspace:write', 'network'],
  enabled: true,
  triggers: ['schedule'],
  schedule: 'day',
  config: {},
  configFile: '.orgdown/plugins/page-mirror/config.json',
  lastRun: null,
  engines: null,
  compatible: true,
};

/** Answers the bridge: the list, and one scheduled turn that creates a file. */
const stubBridge = (): void => {
  vi.stubGlobal('fetch', async (url: string) => {
    const body = url.includes('/plugins/trigger')
      ? {
          results: [
            {
              id: 'page-mirror',
              name: '网页镜像',
              result: {
                text: '取回了 项目文稿（3 行）。',
                writes: [
                  { path: 'journal/attachments/项目文稿.md', content: '#+TITLE: 项目文稿\n' },
                ],
                captures: [],
                creates: [
                  { path: 'journal/attachments/项目文稿.md', text: '#+TITLE: 项目文稿\n' },
                ],
              },
            },
          ],
        }
      : { plugins: [PLUGIN] };
    return { ok: true, status: 200, text: async () => JSON.stringify(body) };
  });
};

/** Points the component at a workspace over an in-memory carrier. */
const seedWorkspace = (): Workspace['storage'] => {
  const storage = createMemoryStorage({});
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

afterEach(() => {
  vi.unstubAllGlobals();
  appPluginStore.forget();
  workspaceRef.current = null;
});

describe('the scheduled turn', () => {
  it('writes the file a plugin produced, and remembers that it produced it', async () => {
    const storage = seedWorkspace();
    stubBridge();

    render(<PluginScheduler />);

    // The creation lands…
    await waitFor(async () => {
      await expect(storage.readText('journal/attachments/项目文稿.md')).resolves.toContain(
        '#+TITLE: 项目文稿',
      );
    });
    /*
     * …**and so does the ownership memory** (`ADR-0150`): without it the next
     * run's `writes` is not applied and its `creates` is refused, which is a
     * connector that can never refresh the file it exists to keep up to date.
     */
    await waitFor(async () => {
      await expect(storage.readText('.orgdown/plugins/page-mirror/produced.json')).resolves.toContain(
        'journal/attachments/项目文稿.md',
      );
    });
  });

  it('waits for the workspace, and never splits a write across two carriers', async () => {
    /*
     * The defect the connector probe found (`A7`): the shell mounts this
     * component immediately, and a scheduled turn fired while the workspace was
     * still resolving. The file landed in the folder the user opened while the
     * produced-files memory landed in the provisional in-memory carrier — so the
     * next turn could not refresh the file it had just written (`ADR-0150`), and
     * a plugin that keeps one file up to date could never do it.
     *
     * Two rules, and this test is the pair: **do not run before the workspace is
     * known**, and when it runs, both halves of one write go to the same place.
     */
    const provisional = seedWorkspace();
    workspaceRef.current = { ...(workspaceRef.current as Workspace), status: 'resolving' };
    stubBridge();

    const view = render(<PluginScheduler />);
    // Nothing is asked yet: the carrier in hand is not the user's workspace.
    await new Promise((resolve) => setTimeout(resolve, 50));
    await expect(
      provisional.readText('journal/attachments/项目文稿.md'),
    ).resolves.toBeNull();

    // The folder arrives; the turn happens against it, whole.
    const folder = createMemoryStorage({});
    workspaceRef.current = {
      ...(workspaceRef.current as Workspace),
      storage: folder,
      status: 'directory',
    };
    view.rerender(<PluginScheduler />);

    await waitFor(async () => {
      await expect(folder.readText('journal/attachments/项目文稿.md')).resolves.toContain(
        '#+TITLE: 项目文稿',
      );
      await expect(folder.readText('.orgdown/plugins/page-mirror/produced.json')).resolves.toContain(
        'journal/attachments/项目文稿.md',
      );
    });
    // And the carrier that was about to be thrown away has nothing.
    await expect(
      provisional.readText('.orgdown/plugins/page-mirror/produced.json'),
    ).resolves.toBeNull();
  });
});
