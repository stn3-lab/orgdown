import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { appendJournalEntry, createJournalEntry, resolveJournalBucket } from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import {
  DEFAULT_WORKSPACE_SETTINGS,
  type TagRule,
  type WorkspaceSettings,
} from '@/shared/lib/settings/workspace-settings';
import TagRulesSection from './TagRulesSection';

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

/** The bucket a test workspace writes into. */
const BUCKET = resolveJournalBucket(new Date(2026, 0, 5), 'weekly');

/**
 * Seeds a workspace with rules, and one entry the queries can find.
 *
 * @param rules - The rules the workspace has.
 * @param body - The entry's text; defaults to one that carries `#会议`.
 * @returns The settings patches the section asked to write.
 */
const seed = (rules: readonly TagRule[], body = '和客户对了一遍需求 #会议'): Partial<WorkspaceSettings>[] => {
  const draft = createJournalEntry(body, { id: 'entry-1', now: new Date(2026, 0, 5, 9).toISOString() });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }

  const updates: Partial<WorkspaceSettings>[] = [];
  workspaceRef.current = {
    storage: createMemoryStorage({ [BUCKET.path]: appendJournalEntry('', draft, BUCKET) }),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { ...DEFAULT_WORKSPACE_SETTINGS, tagRules: rules },
    connectDirectory: async () => false,
    updateSettings: async (patch) => {
      updates.push(patch);
    },
  };
  return updates;
};

afterEach(() => {
  workspaceRef.current = null;
  vi.restoreAllMocks();
});

describe('TagRulesSection', () => {
  it('lists each rule with its condition, its tags and whether it runs', () => {
    seed([
      { name: '会议跟进', query: 'tag:会议', add: ['待跟进'] },
      { name: '暂停的', query: 'tag:旧', add: ['归档'], enabled: false },
    ]);
    render(<TagRulesSection />);

    const running = screen.getByText('会议跟进').closest('li');
    expect(running).not.toBeNull();
    expect(running).not.toHaveClass('rounded-control');
    expect(running).toHaveClass('border-b', 'border-border-subtle');
    expect(running?.closest('ul')).toHaveClass('border-y', 'border-border-toolbar');
    expect(screen.getByText('tag:会议')).toBeInTheDocument();
    expect(screen.getByText('#待跟进')).toBeInTheDocument();
    expect(screen.getByLabelText('会议跟进：启用')).toBeChecked();
    // Off is visible rather than implied: a rule that stopped is a rule the user
    // stopped.
    expect(screen.getByLabelText('暂停的：启用')).not.toBeChecked();
  });

  it('turns a rule off, and writes the whole list', async () => {
    const user = userEvent.setup();
    const updates = seed([
      { name: '会议跟进', query: 'tag:会议', add: ['待跟进'] },
      { name: '另一条', query: 'tag:甲', add: ['甲'] },
    ]);
    render(<TagRulesSection />);

    await user.click(screen.getByLabelText('会议跟进：启用'));

    await waitFor(() => expect(updates).toHaveLength(1));
    expect(updates[0]?.tagRules).toEqual([
      { name: '会议跟进', query: 'tag:会议', add: ['待跟进'], enabled: false },
      { name: '另一条', query: 'tag:甲', add: ['甲'] },
    ]);
  });

  it('drops a rule the user removes', async () => {
    const user = userEvent.setup();
    const updates = seed([
      { name: '会议跟进', query: 'tag:会议', add: ['待跟进'] },
      { name: '另一条', query: 'tag:甲', add: ['甲'] },
    ]);
    render(<TagRulesSection />);

    const row = screen.getByText('会议跟进').closest('li');
    // The two rows each have a delete, so the label says which rule it means.
    await user.click(screen.getByRole('button', { name: '删除规则「会议跟进」' }));

    await waitFor(() => expect(updates).toHaveLength(1));
    expect(row).not.toBeNull();
    expect(updates[0]?.tagRules).toEqual([{ name: '另一条', query: 'tag:甲', add: ['甲'] }]);
  });

  /*
   * The batch half (`F-IA-002` AC27, `ADR-0119`): a rule written today can be run
   * over what is already written, and nothing is touched until the plan has been
   * read and agreed to.
   */
  describe('整理已有的记录', () => {
    it('shows the plan before anything is written', async () => {
      const user = userEvent.setup();
      seed([{ name: '会议跟进', query: 'tag:会议', add: ['待跟进'] }]);
      render(<TagRulesSection />);

      await user.click(screen.getByRole('button', { name: '整理已有的记录：会议跟进' }));

      // The entry carries #会议 and not #待跟进, so one record in one file.
      expect(await screen.findByText(/会改动 1 条记录（1 个文件）/)).toBeInTheDocument();
      expect(screen.getByText(/加上 #待跟进/)).toBeInTheDocument();
      // Nothing has been written yet: the only way out is the plan's own button.
      await expect(
        workspaceRef.current?.storage.readText(BUCKET.path),
      ).resolves.not.toContain('#待跟进');
    });

    it('writes the tags when the plan is agreed to, as one action', async () => {
      const user = userEvent.setup();
      seed([{ name: '会议跟进', query: 'tag:会议', add: ['待跟进'] }]);
      render(<TagRulesSection />);

      await user.click(screen.getByRole('button', { name: '整理已有的记录：会议跟进' }));
      await screen.findByText(/会改动 1 条记录/);
      await user.click(screen.getByRole('button', { name: '就这样' }));

      await waitFor(async () => {
        await expect(workspaceRef.current?.storage.readText(BUCKET.path)).resolves.toContain(
          '#待跟进',
        );
      });
      // Said where the rule lives, and it says the pass is undoable.
      expect(await screen.findByRole('status')).toHaveTextContent('一次 Cmd+Z 可以退回');
    });

    it('says so when the condition matches nothing', async () => {
      const user = userEvent.setup();
      seed([{ name: '空的', query: 'tag:不存在', add: ['甲'] }]);
      render(<TagRulesSection />);

      await user.click(screen.getByRole('button', { name: '整理已有的记录：空的' }));

      expect(await screen.findByText(/找不到任何记录/)).toBeInTheDocument();
      // And the button that would write is not offered as if it worked.
      expect(screen.getByRole('button', { name: '就这样' })).toBeDisabled();
    });
  });

  it('adds a rule through the dialog, with the count it found', async () => {
    const user = userEvent.setup();
    const updates = seed([{ name: '既有', query: 'tag:甲', add: ['甲'] }]);
    render(<TagRulesSection />);

    await user.click(screen.getByRole('button', { name: /添加规则/ }));
    await user.type(screen.getByLabelText('名称'), '会议跟进');
    await user.type(screen.getByLabelText('条件'), 'tag:会议');
    await user.type(screen.getByLabelText('加上这些标签'), '#待跟进');

    // The condition is asked of the real repository, over the seeded entry.
    await waitFor(() =>
      expect(screen.getByText(/这个条件现在能找到 1 条记录/)).toBeInTheDocument(),
    );

    await user.click(screen.getByRole('button', { name: '添加' }));

    await waitFor(() => expect(updates).toHaveLength(1));
    expect(updates[0]?.tagRules).toEqual([
      { name: '既有', query: 'tag:甲', add: ['甲'] },
      { name: '会议跟进', query: 'tag:会议', add: ['待跟进'] },
    ]);
  });

  it('opens the dialog on the rule being edited and keeps it switched off', async () => {
    const user = userEvent.setup();
    const updates = seed([
      { name: '会议跟进', query: 'tag:会议', add: ['待跟进'], enabled: false },
    ]);
    render(<TagRulesSection />);

    await user.click(screen.getByRole('button', { name: '编辑规则「会议跟进」' }));
    await user.type(screen.getByLabelText('条件'), ' or tag:复盘');
    await user.click(screen.getByRole('button', { name: '保存' }));

    await waitFor(() => expect(updates).toHaveLength(1));
    /*
     * Rewriting a condition is not the same act as switching a rule on, so an
     * edit leaves it paused — the user asked for silence.
     */
    expect(updates[0]?.tagRules).toEqual([
      { name: '会议跟进', query: 'tag:会议 or tag:复盘', add: ['待跟进'], enabled: false },
    ]);
  });
});
