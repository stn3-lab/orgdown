import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TagRuleDialog from './TagRuleDialog';
import type { TagRule } from '@/shared/lib/settings/workspace-settings';

/** What a form hands back when it is saved. */
type Saved = Omit<TagRule, 'enabled'>;

/**
 * Renders the dialog with a stubbed workspace query.
 * @param options - The rule being edited, what the query finds, and what saving does.
 * @returns The `onSave` spy.
 */
const openDialog = ({
  existing = null,
  count = 0,
  onSave = () => undefined,
}: {
  readonly existing?: TagRule | null;
  readonly count?: number;
  readonly onSave?: (rule: Saved) => void;
} = {}) => {
  const save = vi.fn(onSave);
  render(
    <TagRuleDialog
      open
      existing={existing}
      countMatches={async () => count}
      onSave={save}
      onClose={() => undefined}
    />,
  );
  return save;
};

describe('TagRuleDialog', () => {
  it('says how many documents the condition finds, and where the past is handled', async () => {
    const user = userEvent.setup();
    openDialog({ count: 3 });

    await user.type(screen.getByLabelText('条件'), 'tag:会议');

    /*
     * The count is the whole point of the line: a rule is not a way to reorganise
     * what is already written, and the number is how somebody finds that out
     * before saving rather than afterwards.
     */
    await waitFor(() =>
      expect(
        screen.getByText(
          '这个条件现在能找到 3 条记录；新记下的会自动带上标签，已经写下的要在「整理已有的…」里点头才会动。',
        ),
      ).toBeInTheDocument(),
    );
  });

  it('describes the query language when the field is still empty', () => {
    openDialog();

    expect(screen.getByText(/和搜索框同一个语法：tag:、todo:/)).toBeInTheDocument();
  });

  it('will not save until a rule has all three parts', async () => {
    const user = userEvent.setup();
    const save = openDialog();
    const add = screen.getByRole('button', { name: '添加' });

    // Nothing typed: a rule with no condition would match everything.
    expect(add).toBeDisabled();
    await user.type(screen.getByLabelText('名称'), '会议跟进');
    expect(add).toBeDisabled();
    await user.type(screen.getByLabelText('条件'), 'tag:会议');
    // Still nothing to add, so it is still not a rule.
    expect(add).toBeDisabled();
    await user.type(screen.getByLabelText('加上这些标签'), '#待跟进');

    expect(add).toBeEnabled();
    await user.click(add);

    expect(save).toHaveBeenCalledWith({
      name: '会议跟进',
      query: 'tag:会议',
      add: ['待跟进'],
    });
  });

  it('shows the tags it read, so what will be written is on screen', async () => {
    const user = userEvent.setup();
    openDialog();

    await user.type(screen.getByLabelText('加上这些标签'), '#会议、待跟进');

    const chips = screen.getByText('#会议').parentElement;
    expect(within(chips as HTMLElement).getByText('#待跟进')).toBeInTheDocument();
  });

  it('opens with the rule it was given, and saves the edit', async () => {
    const user = userEvent.setup();
    const save = openDialog({
      existing: { name: '会议跟进', query: 'tag:会议', add: ['待跟进'] },
      count: 1,
    });

    expect(screen.getByLabelText('名称')).toHaveValue('会议跟进');
    expect(screen.getByLabelText('条件')).toHaveValue('tag:会议');
    expect(screen.getByLabelText('加上这些标签')).toHaveValue('#待跟进');

    await user.type(screen.getByLabelText('条件'), ' or tag:复盘');
    await user.click(screen.getByRole('button', { name: '保存' }));

    expect(save).toHaveBeenCalledWith({
      name: '会议跟进',
      query: 'tag:会议 or tag:复盘',
      add: ['待跟进'],
    });
  });
});
