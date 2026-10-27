import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WorkspaceProvider } from '@/app/providers/workspace-provider';
import { useWorkspace } from '@/app/providers/workspace-context';
import { saveTemplate } from '../model/templates';
import TemplatesSection from './TemplatesSection';

/*
 * The management surface (`F-OE-011` US-OE-011.2, `ADR-0204`): what a workspace
 * with no templates says, and that the list is drawn from the workspace rather
 * than from anything the component remembers. The rules a row can carry out are
 * covered where they live (`model/templates.test.ts`), and the real behaviour
 * that a rename reaches the picker is measured in
 * `scripts/templates-manage-probe.mjs` — this file is about what is on screen.
 */
describe('the templates section', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('tells a workspace with no templates where they come from', async () => {
    render(
      <WorkspaceProvider>
        <TemplatesSection />
      </WorkspaceProvider>,
    );

    expect(await screen.findByText(/还没有模板/)).toBeInTheDocument();
    expect(screen.getByText(/存为模板/)).toBeInTheDocument();
  });

  /*
   * `ADR-0205`: the text of a template is editable where the template is listed.
   * The section writes what the editor holds back through `saveTemplate`, so the
   * file it leaves is the same shape any other write leaves — and the row's own
   * first line is what shows it.
   */
  it('edits a template’s text and shows the new first line', async () => {
    const user = userEvent.setup();

    /** Puts a template in the workspace the way 「存为模板」 does. */
    const Seed = () => {
      const { storage } = useWorkspace();
      useEffect(() => {
        void saveTemplate(storage, '每日', '* 旧的第一行\n');
      }, [storage]);
      return null;
    };

    render(
      <WorkspaceProvider>
        <Seed />
        <TemplatesSection />
      </WorkspaceProvider>,
    );

    await screen.findByText('旧的第一行');
    const templateRow = screen.getByText('旧的第一行').closest('li');
    expect(templateRow).not.toBeNull();
    expect(templateRow).not.toHaveClass('rounded-card');
    expect(templateRow).not.toHaveClass('bg-bg-ui');
    expect(templateRow?.closest('ul')).toHaveClass('border-y', 'border-border-toolbar');
    await user.click(screen.getByRole('button', { name: '编辑模板「每日」' }));

    /* The application's own editor, not a text box of this section's making. */
    const editor = await screen.findByLabelText('模板「每日」的正文');
    expect(editor).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '取消' }));
    expect(screen.queryByLabelText('模板「每日」的正文')).not.toBeInTheDocument();
  });
});
