import '@testing-library/jest-dom';
import { afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect } from 'vitest';
import App from './App';

/**
 * @file Tests for the main App component.
 */
describe('App Component', () => {
  afterEach(() => {
    // Each test starts at the address it means to test.
    window.history.replaceState({}, '', '/');
  });

  /**
   * Renders the app shell and mounts the journal route.
   * Assertions are awaited so asynchronous workspace resolution settles inside
   * React's act() scope.
   */
  it('renders the application shell and the default route', async () => {
    render(<App />);

    const mainElement = await screen.findByRole('main');
    expect(mainElement).toBeInTheDocument();
    /*
     * The surface introduces itself as the timeline (`ADR-0025`) and says which
     * day the reader is standing in. A date as the title made the page read as
     * a diary, which is only one of the things on it.
     */
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('时间线');
    expect(screen.getByText(/\d{4}年\d{1,2}月\d{1,2}日 周./)).toBeInTheDocument();
  });

  it('keeps the rail’s summary true as the workspace is written to', async () => {
    const user = userEvent.setup();
    render(<App />);

    // The card is the way into the statistics page now: the numbers and the
    // place they are about are one thing.
    const insights = await screen.findByRole('link', { name: /统计/ });
    expect(insights).toHaveTextContent(/0\s*条目/);

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.type(composer, '第一条记录');
    await user.keyboard('{Enter}');

    // A count that only refreshes on page load is a count nobody can trust.
    await waitFor(() => expect(insights).toHaveTextContent(/1\s*条目/));
    expect(insights).toHaveTextContent(/1\s*记录天数/);
    expect(insights).toHaveTextContent(/5\s*字数/);
  });

  it('shows only the capture box when the address asks for a capture window', async () => {
    /*
     * What the desktop shell loads (`ADR-0012` §4): the same application, one
     * surface. A browser can open it too, which is how the surface is developed
     * and tested without Electron.
     */
    window.history.replaceState({}, '', '/?capture=blank');
    const user = userEvent.setup();
    render(<App />);

    const box = await screen.findByLabelText('捕捉内容');
    // No rail, no journal, no pages: the window is the box.
    expect(screen.queryByRole('group', { name: '洞察' })).not.toBeInTheDocument();
    expect(screen.queryByRole('main')).not.toBeInTheDocument();

    await user.click(box);
    await user.type(box, '从窗口记下的一句话');
    await user.click(screen.getByRole('button', { name: '记下来' }));

    // Without a shell nobody hides the window, so it says what it did.
    expect(await screen.findByRole('status')).toHaveTextContent('已记进 Inbox');
  });

  it('carries the destinations a narrow window cannot hold in a rail', async () => {
    const user = userEvent.setup();
    render(<App />);

    /*
     * Below `lg` the rail has no room to be a column (`ADR-0123`), so the same
     * destinations stand at the bottom of the window — and the fifth control
     * opens the rail itself, which is what keeps every other destination (the
     * task lists, the calendar, the review, the views, the settings) reachable
     * on a phone instead of merely absent.
     */
    const bar = await screen.findByRole('navigation', { name: '主要去处' });
    for (const label of ['时间线', '笔记', '待办', '日历']) {
      expect(within(bar).getByRole('link', { name: label })).toBeInTheDocument();
    }

    await user.click(within(bar).getByRole('button', { name: '更多' }));
    const drawer = await screen.findByRole('dialog', { name: '工作区' });
    // The drawer is the rail, so it carries what the bar deliberately does not.
    await user.click(within(drawer).getByRole('link', { name: /^回顾/ }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: '工作区' })).not.toBeInTheDocument();
    });
    expect(await screen.findByRole('heading', { level: 1, name: '回顾' })).toBeInTheDocument();
  });

  it('keeps settings in the rail, and opens them from a page with no trigger of its own', async () => {
    const user = userEvent.setup();
    render(<App />);

    /*
     * Settings are about the workspace, so the rail carries them on every page
     * — including the ones that have no settings button, which is why the
     * dialog is owned above the routes rather than by a page.
     */
    const rail = await screen.findByRole('complementary', { name: '工作区' });
    await user.click(within(rail).getByRole('link', { name: /^笔记/ }));
    expect(await screen.findByRole('heading', { level: 1, name: '笔记' })).toBeInTheDocument();

    await user.click(within(rail).getByRole('button', { name: '设置' }));

    expect(await screen.findByRole('dialog', { name: '设置' })).toBeInTheDocument();
  });

  it('opens the docked chat with the chord, from any page', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('complementary', { name: '对话' })).not.toBeInTheDocument();

    await user.keyboard('{Meta>}i{/Meta}');

    // One chord, one panel, wherever the user happens to be (`F-IA-009`).
    expect(await screen.findByRole('complementary', { name: '对话' })).toBeInTheDocument();

    await user.keyboard('{Meta>}i{/Meta}');

    expect(screen.queryByRole('complementary', { name: '对话' })).not.toBeInTheDocument();
  });

  it('scrolls the content, not the window, so the rail keeps its foot on screen', async () => {
    render(<App />);

    const main = await screen.findByRole('main');
    const rail = screen.getByRole('complementary', { name: '工作区' });

    /*
     * One scrollport, and it is the content column (`docs/design-system.md` §2).
     * While the window itself scrolled, a timeline could be scrolled past the
     * end of its own content; that dragged the sticky rail up with it, and the
     * settings row left the window. jsdom computes no layout, so the contract is
     * asserted on the classes that decide it.
     */
    expect(main).toHaveClass('overflow-y-auto');
    expect(main.parentElement).toHaveClass('h-screen', 'overflow-hidden');
    expect(rail).toHaveClass('lg:h-full');
    expect(rail).not.toHaveClass('lg:sticky');
  });

  it('keeps the pinned notes when the other tabs are closed', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1 });

    /** Writes a note from the list and lands on its page. */
    const create = async (title: string): Promise<void> => {
      // The rail's own row: the compact bar carries the same destination for a
      // narrow window, and a test that means the rail should say so (ADR-0123).
      await user.click(
        within(screen.getByRole('complementary', { name: '工作区' })).getByRole('link', {
          name: /^笔记/,
        }),
      );
      const field = await screen.findByLabelText('新笔记标题');
      await user.type(field, `${title}{Enter}`);
      await screen.findByRole('heading', { name: title });
    };

    const strip = () => screen.getByRole('navigation', { name: '打开的笔记' });
    const tabs = (): readonly (string | null)[] =>
      within(strip())
        .getAllByRole('link')
        .map((link) => link.textContent);

    await create('甲');
    await user.click(screen.getByRole('button', { name: '固定这篇笔记' }));
    await create('乙');
    await create('丙');

    // The pinned note stands at the head of the strip, whatever order they were
    // opened in (`AC-OE-005.6`).
    await waitFor(() => expect(tabs()).toEqual(['甲', '乙', '丙']));

    /*
     * Closing the others is the command a pointer cannot reach: it exists so
     * that the strip's promises hold for somebody driving the keyboard too, and
     * the promise it must keep first is the pin's (`ADR-0109` §2).
     */
    await user.keyboard('{Control>}{Shift>}p{/Shift}{/Control}');
    await user.type(await screen.findByLabelText('搜索命令'), '关闭其他标签');
    await user.keyboard('{Enter}');

    await waitFor(() => expect(tabs()).toEqual(['甲', '丙']));
    // The tab in front is still in front, so the address does not move.
    expect(screen.getByRole('heading', { name: '丙' })).toBeInTheDocument();
  });

  it('gives back the note that was just closed, on the chord everybody knows', async () => {
    /*
     * `AC-OE-005.5`: `⌘⇧T` is "Reopen closed editor" in VS Code (R72) and the same
     * thing in a browser, so a note closed by accident comes back the way a hand
     * already expects — and the switcher offers it in the meantime.
     */
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1 });

    /** Writes a note from the list and lands on its page. */
    const create = async (title: string): Promise<void> => {
      // The rail's own row: the compact bar carries the same destination for a
      // narrow window, and a test that means the rail should say so (ADR-0123).
      await user.click(
        within(screen.getByRole('complementary', { name: '工作区' })).getByRole('link', {
          name: /^笔记/,
        }),
      );
      const field = await screen.findByLabelText('新笔记标题');
      await user.type(field, `${title}{Enter}`);
      await screen.findByRole('heading', { name: title });
    };
    const strip = (): HTMLElement => screen.getByRole('navigation', { name: '打开的笔记' });

    await create('甲');
    await create('乙');

    // Close the note behind the reader: the one in front does not move.
    await user.click(screen.getByRole('button', { name: '关闭标签：甲' }));
    await waitFor(() =>
      expect(
        within(strip())
          .getAllByRole('link')
          .map((link) => link.textContent),
      ).toEqual(['乙']),
    );

    await user.keyboard('{Meta>}{Shift>}t{/Shift}{/Meta}');

    // It comes back beside the one that was open, and in front: reopening is
    // "give me that note", which is the same answer VS Code's chord gives (R72).
    await waitFor(() =>
      expect(
        within(strip())
          .getAllByRole('link')
          .map((link) => link.textContent),
      ).toEqual(['乙', '甲']),
    );
    expect(await screen.findByRole('heading', { name: '甲' })).toBeInTheDocument();
  });
});
