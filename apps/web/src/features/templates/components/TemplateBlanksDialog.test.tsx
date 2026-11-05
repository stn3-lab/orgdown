import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { TemplateBlank } from '@orgdown/orgdown-core';
import TemplateBlanksDialog from './TemplateBlanksDialog';

/**
 * A blank may come with a completion list (`ADR-0247`).
 *
 * Measured on Org 9.8.7: `%^{状态|草稿|定稿|归档}` calls the reader with the
 * **first** value as the default and the rest as a collection, with
 * `require-match` nil — an offer, not a restriction. The dialog has to say all
 * three of those things, which is what these tests check.
 */

const BLANKS: readonly TemplateBlank[] = [
  { index: 0, question: '主题', default: null, options: [] },
  { index: 1, question: '状态', default: '草稿', options: ['定稿', '归档'] },
];

describe('the blanks form', () => {
  it('offers a completion list without enforcing it', async () => {
    const onUse = vi.fn();
    render(
      <TemplateBlanksDialog open blanks={BLANKS} onUse={onUse} onCancel={() => undefined} />,
    );

    const field = screen.getByLabelText('状态');
    // The default is what the field starts at, so taking it is leaving it.
    expect(field).toHaveValue('草稿');
    // The candidates are controls, so the choice does not need a sentence.
    await userEvent.click(screen.getByRole('button', { name: '定稿' }));
    expect(field).toHaveValue('定稿');

    // Something the candidates do not name is allowed: it is an offer.
    await userEvent.clear(field);
    await userEvent.type(field, '搁置');
    await userEvent.click(screen.getByRole('button', { name: '插入' }));

    expect(onUse).toHaveBeenCalledWith(['', '搁置']);
  });

  it('shows no candidate line for a blank that wrote none', () => {
    render(
      <TemplateBlanksDialog open blanks={BLANKS} onUse={() => undefined} onCancel={() => undefined} />,
    );

    const first = screen.getByLabelText('主题').closest('div');
    expect(first).not.toBeNull();
    expect(within(first as HTMLElement).queryByRole('button')).not.toBeInTheDocument();
  });
});
