import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OverflowMenu from './OverflowMenu';

describe('OverflowMenu', () => {
  it('exposes the current choice in a mutually exclusive set', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <OverflowMenu
        label="视图与文件"
        items={[
          { id: 'list', label: '列表布局', checked: true, onSelect },
          { id: 'grid', label: '卡片布局', checked: false, onSelect },
          { id: 'import', label: '导入文稿', onSelect },
        ]}
      />,
    );

    await user.click(screen.getByRole('button', { name: '视图与文件' }));
    const menu = screen.getByRole('menu', { name: '视图与文件' });
    const list = within(menu).getByRole('menuitemradio', { name: '列表布局' });
    expect(list).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(within(menu).getByRole('menuitemradio', { name: '卡片布局' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(within(menu).getByRole('menuitem', { name: '导入文稿' })).toBeInTheDocument();

    await user.keyboard('{ArrowDown}');
    expect(list).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(within(menu).getByRole('menuitemradio', { name: '卡片布局' })).toHaveFocus();
  });
});

