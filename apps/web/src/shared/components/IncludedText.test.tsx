import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { readInclude, type IncludeDirective } from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import IncludedText from './IncludedText';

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

/** The directive a line carries, as the editor reads it. */
const directiveOf = (line: string): IncludeDirective => {
  const directive = readInclude(line);
  if (directive === null) {
    throw new Error(`not an include: ${line}`);
  }
  return directive;
};

/** Renders one directive with the level its line sits at. */
const renderIncluded = (line: string, inducedLevel = 1) =>
  render(
    <MemoryRouter>
      <IncludedText directive={directiveOf(line)} written={line} inducedLevel={inducedLevel} />
    </MemoryRouter>,
  );

describe('another file’s text, where the directive asked for it', () => {
  it('draws the passage, and names where it came from', async () => {
    /*
     * `F-OE-006` US5. The directive itself stays on screen — it is the user's
     * text, and where a passage came from is the first thing a reader wants to
     * know — and the passage is drawn below it, with the source named and
     * linked.
     */
    seed({
      'notes/间隔重复.org': '#+TITLE: 间隔重复\n#+STATUS: draft\n\n* 为什么有效\n忘记不是失败。',
    });

    renderIncluded('#+INCLUDE: "notes/间隔重复.org"');

    expect(await screen.findByText(/忘记不是失败。/u)).toBeInTheDocument();
    const source = screen.getByRole('link', { name: 'notes/间隔重复.org' });
    expect(source).toHaveAttribute('href', '/notes/%E9%97%B4%E9%9A%94%E9%87%8D%E5%A4%8D');
    // The note's own header is not part of the quotation.
    expect(screen.queryByText(/#\+TITLE:/u)).not.toBeInTheDocument();
  });

  it('follows the source when it changes, because nothing was copied', async () => {
    /*
     * The user story asks for the passage to stay in step with its source. That
     * is not a synchronisation feature: the text is *read* every time, so an
     * edit in the other file is the change (`ADR-0002`).
     */
    seed({ 'notes/b.org': '#+TITLE: B\n\n第一版。' });
    // One directive object for both renders, so the update can only come from
    // the workspace's change counter — which is what a write moves.
    const line = '#+INCLUDE: "notes/b.org"';
    const directive = directiveOf(line);
    const view = render(
      <MemoryRouter>
        <IncludedText directive={directive} written={line} inducedLevel={1} />
      </MemoryRouter>,
    );
    expect(await screen.findByText('第一版。')).toBeInTheDocument();

    await workspaceRef.current?.storage.writeText('notes/b.org', '#+TITLE: B\n\n第二版。');
    revision.current += 1;
    view.rerender(
      <MemoryRouter>
        <IncludedText directive={directive} written={line} inducedLevel={1} />
      </MemoryRouter>,
    );

    expect(await screen.findByText('第二版。')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText('第一版。')).not.toBeInTheDocument();
    });
  });

  it('says why a passage is not there rather than drawing nothing', async () => {
    seed({});
    renderIncluded('#+INCLUDE: "notes/gone.org"');

    expect(await screen.findByText(/工作区里没有这个文件/u)).toBeInTheDocument();
  });

  it('takes the section a pointer names', async () => {
    seed({ 'notes/a.org': '#+TITLE: A\n\n* 线索\n线索的话\n* 结论\n结论的话' });
    renderIncluded('#+INCLUDE: "notes/a.org::* 线索"');

    expect(await screen.findByText(/线索的话/u)).toBeInTheDocument();
    expect(screen.queryByText(/结论的话/u)).not.toBeInTheDocument();
    expect(screen.getByText(/· \* 线索/u)).toBeInTheDocument();
  });
});
