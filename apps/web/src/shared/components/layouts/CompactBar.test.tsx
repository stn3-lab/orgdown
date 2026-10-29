import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CompactBar from './CompactBar';

/*
 * The compact bar (`ADR-0282`) is the only navigation a phone has, so what it
 * offers is a contract: the three places, one capture, and the drawer that
 * holds everything else.
 *
 * @returns The bar inside a router.
 */
const renderBar = (path = '/timeline') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <CompactBar />
    </MemoryRouter>,
  );

describe('CompactBar', () => {
  it('offers the three places and one capture, in the prototype’s order', () => {
    renderBar();
    const nav = screen.getByRole('navigation', { name: '主要去处' });

    expect(within(nav).getByRole('link', { name: '随记' })).toHaveAttribute('href', '/timeline');
    expect(within(nav).getByRole('link', { name: '文稿' })).toHaveAttribute('href', '/notes');
    expect(within(nav).getByRole('link', { name: '待办' })).toHaveAttribute('href', '/tasks');
    /*
     * Writing is the middle of the bar rather than a fourth destination: the
     * address it lands on is the record composer's own one-shot request.
     */
    expect(within(nav).getByRole('link', { name: '记一条' })).toHaveAttribute(
      'href',
      '/timeline?compose=1',
    );
  });

  it('keeps 回看 and the settings behind 更多', () => {
    renderBar('/review/time');
    const nav = screen.getByRole('navigation', { name: '主要去处' });

    // 回看 is one destination with three readings, and it is not a bar tab:
    // the drawer's review card is where it lives on a phone.
    expect(within(nav).queryByRole('link', { name: '回看' })).not.toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: '更多' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });
});
