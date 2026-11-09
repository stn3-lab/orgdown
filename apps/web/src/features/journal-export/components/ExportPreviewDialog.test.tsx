import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DEFAULT_EXPORT_LAYOUT } from '@orgdown/orgdown-export';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import * as exportPreview from '../model/export-preview';
import ExportPreviewDialog from './ExportPreviewDialog';

/*
 * The preview's one claim is "this is the file itself" (`ADR-0156`), and the way
 * a preview stops being the file is by taking one fewer step than the thing it
 * previews: the download reads every `#+INCLUDE:` before it writes
 * (`ADR-0169`), and this dialog did not, so a document with a quoted passage was
 * previewed as the directive and written as the passage.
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

/** Points the dialog at a workspace holding the file the document quotes. */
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

describe('the export preview of a document with an include', () => {
  it('does not render the export while the dialog is closed', () => {
    seed({});
    const preview = vi.spyOn(exportPreview, 'previewExportText');
    render(
      <ExportPreviewDialog
        open={false}
        doc={{ title: '宿主', body: '* 一节\n正文', headingOffset: 0 }}
        layout={DEFAULT_EXPORT_LAYOUT}
        onClose={() => undefined}
      />,
    );

    // Scrolling the page rerenders this component with the same document.
    // Parsing and rendering the export there turns reading into background work.
    expect(preview).not.toHaveBeenCalled();
    preview.mockRestore();
  });

  it('shows the passage the file would contain, not the directive', async () => {
    seed({ 'notes/a.org': '#+TITLE: 被引的一篇\n\n* 一节\n一节的话。' });
    const user = userEvent.setup();
    render(
      <ExportPreviewDialog
        open
        doc={{
          title: '宿主',
          body: '* 宿主的一节\n#+INCLUDE: "notes/a.org"',
          headingOffset: 0,
        }}
        layout={DEFAULT_EXPORT_LAYOUT}
        onClose={() => undefined}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Markdown' }));

    // The modal is portaled to `document.body`, outside the render container.
    const preview = document.querySelector<HTMLElement>('[data-export-preview-text]');
    expect(preview).not.toBeNull();
    await waitFor(() => expect(preview?.textContent ?? '').toContain('一节的话。'));
    // The directive itself must not be in the file the user is about to write.
    expect(preview?.textContent ?? '').not.toContain('#+INCLUDE:');
    // And the passage arrives at the level the directive sits at (`ADR-0190`).
    expect(preview?.textContent ?? '').toContain('## 一节');
  });
});
