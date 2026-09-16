import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TaskKeywordsDialog from './TaskKeywordsDialog';

/** A document with a declaration of its own, and one heading using `NEXT`. */
const BODY = [
  '#+TODO: TODO NEXT | DONE',
  '',
  '* TODO write the report',
  '* NEXT waiting on somebody else',
  '',
].join('\n');

const renderDialog = (body = BODY, onSave = vi.fn()) =>
  render(<TaskKeywordsDialog open body={body} onSave={onSave} onClose={() => undefined} />);

describe('the keyword editor', () => {
  it('opens with what the file declares', () => {
    // The fields show the document, not a preference: this dialog writes a line
    // in somebody's file (`ADR-0024`).
    renderDialog();

    expect(screen.getByLabelText('未完成关键词')).toHaveValue('TODO NEXT');
    expect(screen.getByLabelText('已完成关键词')).toHaveValue('DONE');
  });

  it('says which headings would stop being tasks before anything is written', async () => {
    /*
     * Dropping a keyword is a decision about the headings that carry it, so it is
     * counted and said out loud rather than discovered from an empty list — and
     * it appears when the user removes the word, not before.
     */
    const user = userEvent.setup();
    const onSave = vi.fn();
    renderDialog(BODY, onSave);

    // Nothing to warn about while every keyword the document uses is declared.
    expect(screen.queryByRole('status')).toBeNull();

    await user.clear(screen.getByLabelText('未完成关键词'));
    await user.type(screen.getByLabelText('未完成关键词'), 'TODO');

    const warning = screen.getByRole('status');
    expect(warning).toHaveTextContent('NEXT');
    expect(warning).toHaveTextContent('不是任务');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('refuses a set that could not be read back, and writes nothing', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    renderDialog(BODY, onSave);

    await user.clear(screen.getByLabelText('未完成关键词'));

    expect(screen.getByRole('alert')).toHaveTextContent('至少要有一个未完成的关键词');
    expect(screen.getByRole('button', { name: '保存' })).toBeDisabled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('keeps a set the user typed', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    renderDialog(BODY, onSave);

    await user.clear(screen.getByLabelText('未完成关键词'));
    await user.type(screen.getByLabelText('未完成关键词'), 'TODO DOING WAITING');
    await user.click(screen.getByRole('button', { name: '保存' }));

    expect(onSave).toHaveBeenCalledWith({
      open: ['TODO', 'DOING', 'WAITING'],
      done: ['DONE'],
    });
    // `NEXT` has left the set and is still on a heading in the file, so the
    // warning stays: it is about the file, not about the form.
    expect(screen.getByRole('status')).toHaveTextContent('NEXT');
  });
});
