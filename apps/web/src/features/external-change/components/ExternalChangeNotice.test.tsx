import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import {
  announceExternalChange,
  EXTERNAL_CHANGE_NOTICE_MS,
  resetExternalChanges,
} from '@/shared/lib/workspace/external-change';
import ExternalChangeNotice from './ExternalChangeNotice';

afterEach(() => {
  resetExternalChanges();
});

describe('ExternalChangeNotice', () => {
  it('says nothing until the folder changes', () => {
    render(<ExternalChangeNotice />);

    /*
     * The common case: the notice has to be absent on every ordinary launch, or
     * it is furniture rather than information.
     */
    expect(screen.queryByRole('complementary', { name: '工作区在别处被改过' })).toBeNull();
  });

  it('says the file changed elsewhere, and then goes away', async () => {
    vi.useFakeTimers();
    render(<ExternalChangeNotice />);

    act(() => {
      announceExternalChange(1_000);
    });

    expect(
      screen.getByRole('complementary', { name: '工作区在别处被改过' }),
    ).toHaveTextContent('工作区在别处被改过，已经重新读取。');

    // Eight seconds: long enough to read, short enough to ignore.
    act(() => {
      vi.advanceTimersByTime(EXTERNAL_CHANGE_NOTICE_MS + 10);
    });
    expect(screen.queryByRole('complementary', { name: '工作区在别处被改过' })).toBeNull();
    vi.useRealTimers();
  });

  it('comes back when a second write lands', () => {
    vi.useFakeTimers();
    render(<ExternalChangeNotice />);

    act(() => {
      announceExternalChange(1_000);
    });
    act(() => {
      vi.advanceTimersByTime(EXTERNAL_CHANGE_NOTICE_MS + 10);
    });
    expect(screen.queryByRole('complementary', { name: '工作区在别处被改过' })).toBeNull();

    // A syncing folder writes more than once; each is its own fact.
    act(() => {
      announceExternalChange(20_000);
    });
    expect(screen.getByRole('complementary', { name: '工作区在别处被改过' })).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('can be put away by hand', async () => {
    const user = userEvent.setup();
    render(<ExternalChangeNotice />);
    act(() => {
      announceExternalChange(1_000);
    });

    await user.click(screen.getByRole('button', { name: '知道了' }));

    expect(screen.queryByRole('complementary', { name: '工作区在别处被改过' })).toBeNull();
  });
});
