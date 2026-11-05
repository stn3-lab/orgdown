import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatCell, StatGrid } from './StatGrid';

describe('StatGrid', () => {
  it('keeps three numbers on one phone row instead of leaving a half-row hole', () => {
    render(
      <StatGrid label="本周" columns={3}>
        <StatCell value="1" label="随记" />
        <StatCell value="2" label="计时" />
        <StatCell value="3" label="到期" />
      </StatGrid>,
    );

    const grid = screen.getByRole('group', { name: '本周' });
    expect(grid).toHaveClass('grid-cols-3');
    expect(grid).toHaveClass('[&>*:not(:first-child)]:border-l');
  });
});
