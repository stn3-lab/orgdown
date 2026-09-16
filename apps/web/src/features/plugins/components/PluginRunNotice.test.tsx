import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { appPluginStore } from '../store/plugin-store';
import PluginRunNotice from './PluginRunNotice';

afterEach(() => {
  appPluginStore.forget();
});

describe('PluginRunNotice', () => {
  it('shows what a plugin answered a command with, and what it asked for', async () => {
    /*
     * A command closes the palette and returns to the document, so this corner is
     * the only place its answer can be read (`ADR-0134`). What it *asked for* is
     * shown beside what happened, because a plugin does not write (`ADR-0036`):
     * the entry it asked for was written by the application, and the file it
     * asked to change was not touched at all.
     */
    appPluginStore.record({
      id: 'word-count',
      name: '字数统计',
      via: 'command',
      at: 1,
      result: {
        text: '12 个字',
        writes: [{ path: 'notes/reading.org', content: '…' }],
        captures: ['一条'],
        creates: [],
      },
      written: 1,
    });
    render(<PluginRunNotice />);

    const notice = await screen.findByRole('complementary', { name: '插件的结果' });
    expect(notice).toHaveTextContent('字数统计');
    expect(notice).toHaveTextContent('12 个字');
    expect(notice).toHaveTextContent('已经替它写进时间线 1 条。');
    expect(notice).toHaveTextContent('它请求修改：notes/reading.org（没有替你改）');
  });

  it('stays quiet for a run nobody asked for', async () => {
    /*
     * A capture-triggered run is the silent kind: the entry it wrote is in the
     * timeline and the run is listed in the settings. A notice after every
     * capture would be the application talking over the person writing, which is
     * the opposite of what this product promises.
     */
    appPluginStore.record({
      id: 'word-count',
      name: '字数统计',
      via: 'capture',
      at: 2,
      result: { text: '刚记下的这条有 3 个字。', writes: [], captures: [], creates: [] },
    });
    render(<PluginRunNotice />);

    expect(screen.queryByRole('complementary', { name: '插件的结果' })).not.toBeInTheDocument();
  });

  it('can be dismissed, and stays dismissed for that run', async () => {
    appPluginStore.record({
      id: 'word-count',
      name: '字数统计',
      via: 'command',
      at: 3,
      result: { text: '12 个字', writes: [], captures: [], creates: [] },
    });
    const user = userEvent.setup();
    render(<PluginRunNotice />);

    await user.click(await screen.findByRole('button', { name: '知道了' }));

    expect(screen.queryByRole('complementary', { name: '插件的结果' })).not.toBeInTheDocument();
  });
});
