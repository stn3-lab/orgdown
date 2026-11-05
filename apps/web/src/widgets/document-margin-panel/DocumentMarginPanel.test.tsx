import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import DocumentMarginPanel from './DocumentMarginPanel';

describe('DocumentMarginPanel', () => {
  it('opens on the outline and switches to references in the same margin', async () => {
    const user = userEvent.setup();
    render(
      <DocumentMarginPanel
        outline={<p>分节导航</p>}
        references={<p>引用材料</p>}
        referenceCount={1}
      />,
    );

    const margin = screen.getByRole('complementary', { name: '文稿侧栏' });
    const outlineTab = within(margin).getByRole('tab', { name: '大纲' });
    const referencesTab = within(margin).getByRole('tab', { name: /^引用/ });

    expect(outlineTab).toHaveAttribute('aria-selected', 'true');
    expect(referencesTab).toHaveAttribute('aria-selected', 'false');
    expect(within(margin).getByRole('tabpanel', { name: '大纲' })).toHaveTextContent(
      '分节导航',
    );

    await user.click(referencesTab);

    expect(outlineTab).toHaveAttribute('aria-selected', 'false');
    expect(referencesTab).toHaveAttribute('aria-selected', 'true');
    expect(margin).toHaveAttribute('data-document-sidebar-mode', 'references');
    expect(within(margin).getByRole('tabpanel', { name: '引用' })).toHaveTextContent(
      '引用材料',
    );
  });

  it('switches its content without replacing the panel instance or its width', async () => {
    const user = userEvent.setup();
    render(
      <DocumentMarginPanel
        outline={<p>分节导航</p>}
        references={<p>引用材料</p>}
        referenceCount={2}
      />,
    );

    const margin = screen.getByRole('complementary', { name: '文稿侧栏' });
    expect(margin).toHaveClass('w-full');

    await user.click(within(margin).getByRole('tab', { name: /^引用/ }));

    expect(screen.getByRole('complementary', { name: '文稿侧栏' })).toBe(margin);
    expect(screen.getByRole('complementary', { name: '文稿侧栏' })).toHaveClass('w-full');
  });

  it('adds document information as a third reading without making it the default', async () => {
    const user = userEvent.setup();
    render(
      <DocumentMarginPanel
        outline={<p>分节导航</p>}
        references={<p>引用材料</p>}
        referenceCount={0}
        info={<p>文档属性</p>}
        infoCount={3}
      />,
    );

    const margin = screen.getByRole('complementary', { name: '文稿侧栏' });
    const infoTab = within(margin).getByRole('tab', { name: /^信息/ });

    expect(within(margin).getByRole('tab', { name: '大纲' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(infoTab).toHaveAttribute('aria-selected', 'false');
    expect(infoTab).toHaveTextContent('3');

    await user.click(infoTab);

    expect(infoTab).toHaveAttribute('aria-selected', 'true');
    expect(margin).toHaveAttribute('data-document-sidebar-mode', 'info');
    expect(within(margin).getByRole('tabpanel', { name: '信息' })).toHaveTextContent(
      '文档属性',
    );
  });
});
