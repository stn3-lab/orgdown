import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import DocumentText from './DocumentText';
import { CHECKBOX_BOX_CLASS, CHECKBOX_TARGET_CLASS } from './checkbox-geometry';

const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));
/** The workspace's change counter, which is what makes a passage follow its source. */
const revision = vi.hoisted(() => ({ current: 0 }));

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

vi.mock('@/app/providers/use-workspace-repositories', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/app/providers/use-workspace-repositories')>();
  return { ...actual, useWorkspaceRevision: () => revision.current };
});

/** Points the component at a workspace with these files. */
const seed = (files: Record<string, string>): void => {
  workspaceRef.current = {
    storage: createMemoryStorage(files),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

describe('a document drawn with somebody else’s text in it', () => {
  it('draws the passage where the line asked for it', async () => {
    /*
     * `F-OE-006` US5, on the surfaces that are not the editor: an entry or a
     * note that quotes another file reads as that file's text, and the reader
     * is told where it came from.
     */
    seed({ 'notes/间隔重复.org': '#+TITLE: 间隔重复\n\n忘记不是失败，是间隔本身在起作用。' });

    render(
      <MemoryRouter>
        <DocumentText content={'我的开头\n#+INCLUDE: "notes/间隔重复.org"\n我的结尾'} />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/忘记不是失败/u)).toBeInTheDocument();
    expect(screen.getByText('我的开头')).toBeInTheDocument();
    expect(screen.getByText('我的结尾')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'notes/间隔重复.org' })).toHaveAttribute(
      'href',
      '/notes/%E9%97%B4%E9%9A%94%E9%87%8D%E5%A4%8D',
    );
  });

  it('says why rather than drawing nothing when the file cannot be read', async () => {
    // The same four sentences the editor's widget shows, from the same code: a
    // surface that invented its own would be the one that forgets the guard.
    seed({});

    render(
      <MemoryRouter>
        <DocumentText content={'#+INCLUDE: "notes/没有这一篇.org"'} />
      </MemoryRouter>,
    );

    expect(await screen.findByText('工作区里没有这个文件。')).toBeInTheDocument();
  });
});

describe('the lines a document owns', () => {
  it('reports a checkbox with the document’s line number, not the run’s', async () => {
    /*
     * The offset is the whole reason this component computes where each run
     * starts: a toggle is applied to a line of the *entry*, and a run drawn
     * after an include starts at line 1 rather than at line 0. Getting this
     * wrong would tick the wrong line — silently, and only in entries that
     * quote something.
     */
    seed({ 'notes/间隔重复.org': '别人的一段话' });
    const onToggle = vi.fn();

    render(
      <MemoryRouter>
        <DocumentText
          content={'#+INCLUDE: "notes/间隔重复.org"\n- [ ] 之后的事'}
          onToggleCheckbox={onToggle}
        />
      </MemoryRouter>,
    );

    const own = await screen.findByRole('checkbox', { name: '切换任务状态' });
    /*
     * The reading surface and the editor's widget draw the box from the same
     * geometry (`checkbox-geometry.ts`), so opening the line for writing does
     * not move it (`ADR-0289`).
     */
    expect(own.className).toBe(CHECKBOX_BOX_CLASS);
    expect(own.parentElement?.className).toBe(CHECKBOX_TARGET_CLASS);
    fireEvent.click(own);

    expect(onToggle).toHaveBeenCalledWith(1);
  });

  it('draws a half-done task as a box that says so', async () => {
    render(
      <MemoryRouter>
        <DocumentText content={'- [-] 一半'} onToggleCheckbox={vi.fn()} />
      </MemoryRouter>,
    );

    const box = await screen.findByRole('checkbox', { name: '切换任务状态' });
    // Org writes a half-done task as `[-]`, which is a state, not a third kind
    // of control (`ADR-0289`).
    expect((box as HTMLInputElement).indeterminate).toBe(true);
  });

  it('leaves a checkbox inside the passage alone', async () => {
    /*
     * It belongs to the other file. Drawing it as a control would offer a click
     * that edits a document the reader is not looking at, which is the reason
     * the passage is framed at all.
     */
    seed({ 'notes/清单.org': '- [ ] 别人的事\n- [X] 别人做完的事' });

    render(
      <MemoryRouter>
        <DocumentText
          content={'#+INCLUDE: "notes/清单.org"\n- [ ] 我的事'}
          onToggleCheckbox={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/别人的事/u)).toBeInTheDocument();
    // One control on screen: the entry's own line. The passage shows characters.
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(screen.getByText('[ ]')).toBeInTheDocument();
  });
});
