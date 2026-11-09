import '@testing-library/jest-dom';
import { afterEach, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { WELCOME_SEEN_KEY } from '@/shared/lib/settings/welcome';
import App from './App';

/**
 * A Web Storage stand-in that answers synchronously.
 *
 * This runtime has none, and the application needs one for two things: the
 * welcome flag (`ADR-0280`) and the cached appearance.
 *
 * @param entries - What the device already remembers.
 * @returns The stub to install as `localStorage`.
 */
const storageStub = (entries: readonly (readonly [string, string])[] = []) => {
  const cache = new Map(entries);
  return {
    getItem: (key: string) => cache.get(key) ?? null,
    setItem: (key: string, value: string) => {
      cache.set(key, value);
    },
    removeItem: (key: string) => {
      cache.delete(key);
    },
    clear: () => cache.clear(),
    key: () => null,
    get length() {
      return cache.size;
    },
  };
};

/**
 * @file Tests for the main App component.
 */
describe('App Component', () => {
  /*
   * The welcome screen is the first visit only (`ADR-0280`), and this suite is
   * about every visit after it; the one test that wants the first visit
   * removes the flag itself.
   */
  beforeEach(() => {
    vi.stubGlobal('localStorage', storageStub([[WELCOME_SEEN_KEY, '1']]));
  });

  afterEach(() => {
    // Each test starts at the address and material it means to test.
    window.history.replaceState({}, '', '/');
    try {
      globalThis.localStorage?.clear();
    } catch {
      // Some test runtimes disable the Web Storage API.
    }
    document.documentElement.classList.remove('dark');
    vi.unstubAllGlobals();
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
    expect(mainElement).toHaveAttribute('data-work-surface', 'card');
    /*
     * The surface introduces itself as the timeline (`ADR-0025`) and says which
     * day the reader is standing in. A date as the title made the page read as
     * a diary, which is only one of the things on it.
     */
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('随记');
    expect(screen.getByText(/\d{4}年\d{1,2}月\d{1,2}日 周./)).toBeInTheDocument();
  });

  it('lays the notes index directly on the window stage', async () => {
    window.history.replaceState({}, '', '/notes');
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: '文稿' })).toBeInTheDocument();
    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('data-work-surface', 'stage');
    expect(main).toHaveClass('bg-transparent');
    expect(main).not.toHaveClass('rounded-content-card', 'shadow-content');
  });

  it('lands the old reading addresses on 光阴', async () => {
    /*
     * `/review/time`, `/review/organise`, `/review/discover`, `/calendar` and
     * `/insights` were five addresses for one door (`ADR-0288`). The query and
     * the hash travel with the redirect because they name the week and the
     * section somebody meant to open.
     */
    window.history.replaceState({}, '', '/review/discover?scale=week&anchor=2026-09-14#时间花在哪');
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('光阴');
    await waitFor(() => expect(window.location.pathname).toBe('/insight'));
    expect(window.location.search).toBe('?scale=week&anchor=2026-09-14');
    expect(decodeURIComponent(window.location.hash)).toBe('#时间花在哪');
  });

  it('opens on the welcome the first time this window starts', async () => {
    globalThis.localStorage.removeItem(WELCOME_SEEN_KEY);
    render(<App />);

    /*
     * `ADR-0280`: the welcome stands outside the shell — no rail, no card, no
     * compact bar — because there is no workspace to navigate yet.
     */
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('先记下来');
    expect(screen.queryByRole('complementary', { name: '工作区' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: '主要去处' })).not.toBeInTheDocument();
  });

  it('keeps the rail’s 光阴 card true as the workspace is written to', async () => {
    const user = userEvent.setup();
    render(<App />);

    /*
     * An untouched workspace has no week to report, so the card is not drawn:
     * a card reading "0 条记录" every first morning is furniture, not a fact.
     */
    const rail = await screen.findByRole('complementary', { name: '工作区' });
    expect(within(rail).queryByRole('link', { name: '光阴' })).not.toBeInTheDocument();

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.type(composer, '第一条记录');
    await user.keyboard('{Enter}');

    // The card and the page behind it read the same workspace snapshot, so the
    // count refreshes when the file does.
    const insight = await within(rail).findByRole('link', { name: '回看' });
    await waitFor(() => expect(insight).toHaveTextContent(/^1条$/));
  });

  it('takes a rail capture to the composer and consumes the request', async () => {
    window.history.replaceState({}, '', '/timeline?compose=1');
    render(<App />);

    const composer = await screen.findByLabelText('写点什么');
    await waitFor(() => expect(composer).toHaveFocus());
    await waitFor(() => expect(window.location.search).not.toContain('compose=1'));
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
     * three destinations and the week stand at the bottom of the window — and
     * **更多** opens the rail itself, which is what keeps everything the bar
     * deliberately leaves out (settings, chat, the 光阴 card) reachable on a
     * phone instead of merely absent.
     */
    const bar = await screen.findByRole('navigation', { name: '主要去处' });
    for (const label of ['随记', '文稿', '待办']) {
      expect(within(bar).getByRole('link', { name: label })).toBeInTheDocument();
    }
    // The raised middle is the capture (`ADR-0282`), and it lands on the
    // composer's own one-shot request rather than on a sheet of its own.
    expect(within(bar).getByRole('link', { name: '记一条' })).toHaveAttribute(
      'href',
      '/timeline?compose=1',
    );

    await user.click(within(bar).getByRole('button', { name: '更多' }));
    const drawer = await screen.findByRole('dialog', { name: '工作区' });
    // The drawer is the rail, so it carries what the bar deliberately does not.
    await user.click(within(drawer).getByRole('link', { name: '设置' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: '工作区' })).not.toBeInTheDocument();
    });
    expect(await screen.findByRole('heading', { level: 1, name: '设置' })).toBeInTheDocument();
  });

  it('keeps settings in the rail, and opens them from any page', async () => {
    const user = userEvent.setup();
    render(<App />);

    /*
     * Settings are about the workspace, so the rail carries them on every page
     * — including the ones that have no settings button of their own. They are a
     * page rather than a sheet (`ADR-0266`), so the row arrives at an address.
     */
    const rail = await screen.findByRole('complementary', { name: '工作区' });
    await user.click(within(rail).getByRole('link', { name: /^文稿/ }));
    expect(await screen.findByRole('heading', { level: 1, name: '文稿' })).toBeInTheDocument();

    await user.click(within(rail).getByRole('link', { name: '设置' }));

    expect(await screen.findByRole('heading', { level: 1, name: '设置' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/settings');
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

  it('scrolls inside the content card so its overlays stay on the card', async () => {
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
    const scrollport = main.querySelector('[data-main-scroll]');

    expect(main).toHaveClass(
      'overflow-hidden',
      'rounded-content-card',
      'bg-bg-content',
      'border-border-content',
    );
    expect(scrollport).toHaveClass('overflow-y-auto', 'rounded-[inherit]');
    /*
     * The transparent rail and the one work card stand on the same plane under
     * the window chrome (`ADR-0268`): the shell row holds both, and the canvas
     * is its parent.
     */
    const row = main.closest('[data-app-shell-row]');
    expect(row).toHaveAttribute('data-app-shell-row');
    expect(row?.parentElement).toHaveClass('app-canvas', 'h-screen', 'overflow-hidden');
    expect(row?.parentElement?.querySelector('[data-app-chrome]')).toBeInTheDocument();
    expect(rail).toHaveClass('h-full');
    expect(rail).not.toHaveClass('lg:sticky');
    expect(rail).not.toHaveClass('border-r');
    expect(rail).not.toHaveClass('bg-bg-sidebar');
    expect(rail).toHaveClass('w-[var(--app-rail-width)]');
    expect(rail).not.toHaveClass('app-sidebar-material');
    expect(rail).not.toHaveClass('rounded-[var(--app-content-radius)]');

    /*
     * The composer is a row of the stream, not an overlay parked over it
     * (`ADR-0269`): scrolling away from it is what detaches it.
     */
    const composer = await screen.findByRole('textbox', { name: '写点什么' });
    expect(main).toContainElement(composer);
    expect(scrollport).toContainElement(composer);
    expect(composer.closest('[data-composer]')).toHaveAttribute('data-composer-variant', 'inline');
  });

  it('folds and unfolds the rail without giving the page its own sidebar', async () => {
    const user = userEvent.setup();
    render(<App />);

    const rail = await screen.findByRole('complementary', { name: '工作区' });
    const row = rail.closest('[data-app-shell-row]');
    expect(row).toHaveAttribute('data-sidebar-state', 'expanded');

    await user.click(screen.getByRole('button', { name: '收起侧栏' }));

    expect(row).toHaveAttribute('data-sidebar-state', 'collapsed');
    const slot = row?.querySelector('[data-sidebar-slot]');
    expect(slot).toHaveClass('w-0', 'opacity-0', 'pointer-events-none');
    expect(slot).toHaveAttribute('inert');
    expect(screen.getByRole('button', { name: '展开侧栏' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(screen.getByRole('button', { name: '展开侧栏' }));

    expect(row).toHaveAttribute('data-sidebar-state', 'expanded');
    expect(slot).toHaveClass('w-[var(--app-rail-width)]', 'opacity-100');
    expect(slot).not.toHaveAttribute('inert');
  });

  it('redirects a legacy cluster address into the withdrawn document reading', async () => {
    window.history.replaceState(
      {},
      '',
      `/clusters/${encodeURIComponent('技术调研')}?view=canvas&entry=card-1#inspector`,
    );
    render(<App />);

    await waitFor(() => {
      expect(window.location.pathname).toBe(`/notes/${encodeURIComponent('技术调研')}`);
    });
    expect(window.location.search).toBe('?entry=card-1');
    expect(window.location.hash).toBe('#inspector');
  });

  it('keeps open documents in the window chrome and the system destinations in the rail', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1 });

    /** Writes a note and leaves the reader on it. */
    const create = async (title: string): Promise<void> => {
      await user.click(
        within(screen.getByRole('complementary', { name: '工作区' })).getByRole('link', {
          name: /^文稿/,
        }),
      );
      const field = await screen.findByLabelText('新文稿标题');
      await user.type(field, `${title}{Enter}`);
      /*
       * The notes list renders the new title as an `h2` before the route change
       * settles. The document identity is the `h1`, so waiting for that level
       * prevents the next create from starting during the first note's mount.
       */
      await screen.findByRole('heading', { level: 1, name: title });
    };

    await create('窗格');
    const strip = await screen.findByRole('navigation', { name: '窗口标签' });
    const chrome = screen.getByRole('banner');
    const main = screen.getByRole('main');
    expect(strip.querySelectorAll('[data-home-tab]')).toHaveLength(0);
    expect(chrome.querySelectorAll('[data-home-tab]')).toHaveLength(0);
    expect(chrome.querySelector('[data-app-home]')).toBeNull();
    expect(
      within(screen.getByRole('complementary', { name: '工作区' })).getByRole('link', {
        name: '回到应用主页',
      }),
    ).toHaveAttribute('href', '/');
    expect(
      Array.from(strip.querySelectorAll('[data-document-tab] a')).map(
        (link) => link.textContent,
      ),
    ).toEqual(['窗格']);
    expect(within(strip).getByRole('link', { name: '窗格' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    // The strip is part of the window's one chrome row, not a title row inside
    // the paper and not a second row above it.
    expect(main).not.toContainElement(strip);
    expect(document.querySelector('[data-main-scroll]')).not.toContainElement(strip);
    expect(document.querySelector('[data-app-chrome]')).toContainElement(strip);
    expect(main.closest('[data-work-area]')?.firstElementChild).toBe(main);

    await create('窗格乙');
    expect(
      await within(screen.getByRole('navigation', { name: '窗口标签' })).findByRole('link', {
        name: '窗格乙',
      }),
    ).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('keeps the tab, page heading and frontmatter on the same title', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1 });

    await user.click(
      within(screen.getByRole('complementary', { name: '工作区' })).getByRole('link', {
        name: /^文稿/,
      }),
    );
    const field = await screen.findByLabelText('新文稿标题');
    await user.type(field, '旧标题{Enter}');

    const heading = await screen.findByRole('heading', { level: 1, name: '旧标题' });
    await user.click(within(heading).getByRole('button'));
    const title = await screen.findByLabelText('文稿标题');
    await user.click(screen.getByRole('button', { name: '添加副标题' }));
    const subtitle = await screen.findByLabelText('文稿副标题');
    await user.clear(title);
    await user.type(title, '新标题');
    await user.type(subtitle, '新副标题');

    // Leaving the inline title block is a commit. The chrome and the document
    // must then read the same metadata the file now contains.
    await user.tab();

    expect(
      await screen.findByRole('heading', { level: 1, name: '新标题' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '新副标题' })).toBeInTheDocument();
    expect(
      await within(screen.getByRole('navigation', { name: '窗口标签' })).findByRole('link', {
        name: '新标题',
      }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('navigation', { name: '窗口标签' })).queryByRole('link', {
        name: '旧标题',
      }),
    ).not.toBeInTheDocument();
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
          name: /^文稿/,
        }),
      );
      const field = await screen.findByLabelText('新文稿标题');
      await user.type(field, `${title}{Enter}`);
      await screen.findByRole('heading', { level: 1, name: title });
    };

    const strip = () => screen.getByRole('navigation', { name: '窗口标签' });
    const tabs = (): readonly (string | null)[] =>
      Array.from(strip().querySelectorAll<HTMLAnchorElement>('[data-document-tab] a')).map(
        (link) => link.textContent,
      );

    await create('甲');
    await user.click(screen.getByRole('button', { name: '更多文稿操作' }));
    await user.click(screen.getByRole('menuitemradio', { name: '固定' }));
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
          name: /^文稿/,
        }),
      );
      const field = await screen.findByLabelText('新文稿标题');
      await user.type(field, `${title}{Enter}`);
      await screen.findByRole('heading', { level: 1, name: title });
    };
    const strip = (): HTMLElement => screen.getByRole('navigation', { name: '窗口标签' });
    const tabs = (): readonly (string | null)[] =>
      Array.from(strip().querySelectorAll<HTMLAnchorElement>('[data-document-tab] a')).map(
        (link) => link.textContent,
      );

    await create('甲');
    await create('乙');

    // Close the note behind the reader: the one in front does not move.
    const stripBeforeClose = await screen.findByRole('navigation', { name: '窗口标签' });
    await user.click(
      within(stripBeforeClose).getByRole('button', { name: '关闭标签：甲' }),
    );
    await waitFor(() =>
      expect(
        Array.from(strip().querySelectorAll<HTMLAnchorElement>('[data-document-tab] a')).map(
          (link) => link.textContent,
        ),
      ).toEqual(['乙']),
    );
    expect(screen.getByRole('heading', { name: '乙' })).toBeInTheDocument();

    await user.keyboard('{Meta>}{Shift>}t{/Shift}{/Meta}');

    // It comes back beside the one that was open, and in front: reopening is
    // "give me that note", which is the same answer VS Code's chord gives (R72).
    await waitFor(() => expect(tabs()).toEqual(['乙', '甲']));
    expect(await screen.findByRole('heading', { name: '甲' })).toBeInTheDocument();
  });
});
