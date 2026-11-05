import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ExportSectionDialog from './ExportSectionDialog';

const BODY = ['* Summary', '  it works', '** Detail', '  because', '* Follow ups', '  later'].join(
  '\n',
);

const renderDialog = (body = BODY) => {
  const onExport = vi.fn();
  const onClose = vi.fn();
  render(
    <ExportSectionDialog open onClose={onClose} body={body} onExport={onExport} />,
  );
  return { onExport, onClose };
};

describe('ExportSectionDialog', () => {
  it('lists the note headings, so a section can be chosen without a cursor', () => {
    renderDialog();

    // The reading surface has no caret, which is why the sections are listed.
    expect(screen.getByRole('button', { name: 'Summary' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Detail' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Follow ups' })).toBeInTheDocument();
  });

  it('hands back the section and the format, and closes', async () => {
    const user = userEvent.setup();
    const { onExport, onClose } = renderDialog();

    await user.click(screen.getByRole('button', { name: 'HTML' }));
    await user.click(screen.getByRole('button', { name: 'Detail' }));

    expect(onExport).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Detail', lines: ['** Detail', '  because'] }),
      'html',
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('says so when there is nothing to choose', () => {
    renderDialog('just a thought');

    expect(screen.getByText('这篇文稿没有可单独导出的标题。')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Summary' })).not.toBeInTheDocument();
  });
});
