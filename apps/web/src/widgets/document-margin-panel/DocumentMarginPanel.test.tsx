import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import DocumentMarginPanel from './DocumentMarginPanel';

describe('DocumentMarginPanel', () => {
  it('draws one evidence stream without section headings or tabs', () => {
    render(
      <DocumentMarginPanel
        evidence={
          <>
            <p>引用材料</p>
            <p>文档属性</p>
          </>
        }
      />,
    );

    const margin = screen.getByRole('complementary', { name: '文稿侧栏' });
    const stream = margin.querySelector('[data-evidence-stream]');

    expect(stream).toContainElement(within(margin).getByText('引用材料'));
    expect(stream).toContainElement(within(margin).getByText('文档属性'));
    expect(within(margin).queryByRole('tab')).not.toBeInTheDocument();
    expect(within(margin).queryByRole('region', { name: '引用' })).not.toBeInTheDocument();
    expect(within(margin).queryByRole('region', { name: '信息' })).not.toBeInTheDocument();
    expect(margin).toHaveAttribute('data-document-sidebar-mode', 'evidence');
  });
});
