import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import PageContextNav from './PageContextNav';

describe('PageContextNav', () => {
  it('exists only where the rail cannot own the contextual map', () => {
    render(
      <PageContextNav label="切换清单">
        <button type="button">重要</button>
      </PageContextNav>,
    );

    const navigation = screen.getByRole('navigation', { name: '切换清单' });
    expect(navigation).toHaveClass('lg:hidden');
    expect(navigation).toHaveAttribute('data-page-context-nav');
    expect(navigation).toHaveAttribute('data-context-navigation-owner', 'page');
  });

  it('keeps the section and inline spacing roles distinct', () => {
    const { rerender } = render(
      <PageContextNav label="设置分节" variant="section">
        <button type="button">工作区</button>
      </PageContextNav>,
    );
    expect(screen.getByRole('navigation', { name: '设置分节' })).toHaveClass('mb-5');

    rerender(
      <PageContextNav label="设置分节" variant="inline">
        <button type="button">工作区</button>
      </PageContextNav>,
    );
    expect(screen.getByRole('navigation', { name: '设置分节' })).toHaveClass('pb-3');
  });
});
