import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import {
  appendJournalEntry,
  createJournalEntry,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { appPluginStore } from '@/features/plugins/store/plugin-store';
import type { PluginInfo } from '@/shared/api/plugin-bridge';
import ClusterBoardPage from './ClusterBoardPage';

const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));
const locationRef = vi.hoisted(() => ({ current: '' }));

vi.mock('@/app/providers/workspace-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/providers/workspace-context')>();
  return {
    ...actual,
    useWorkspace: () => {
      if (workspaceRef.current === null) {
        throw new Error('Test must seed a workspace before rendering.');
      }
      return workspaceRef.current;
    },
  };
});

/**
 * A board that names an output, the output, and the documents they cite.
 *
 * The board cites 资料; the output cites 资料 **and** 别人的做法. The difference is
 * the point of `ADR-0132`: what is on the canvas is what the **board** holds,
 * not what the article happens to mention.
 */
const seed = (): void => {
  const bucket = resolveJournalBucket(new Date(2026, 8, 7, 9), 'weekly');
  const draft = createJournalEntry('读《人月神话》觉得"没有银弹"这句在排期上最有用 #调研', {
    id: 'entry-1',
    now: new Date(2026, 8, 7, 9).toISOString(),
  });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }

  workspaceRef.current = {
    storage: createMemoryStorage({
      [bucket.path]: appendJournalEntry('', draft, bucket),
      'notes/资料.org': '#+TITLE: 资料\n\n一份参考资料的开头。\n',
      'notes/别人的做法.org': '#+TITLE: 别人的做法\n\n别人怎么做的。\n',
      'notes/技术调研报告.org': [
        '#+TITLE: 技术调研报告',
        '#+STATUS: draft',
        '',
        '* 结论',
        '  两种做法都行，见 [[orgdown://note/资料][资料]] 与 [[orgdown://note/别人的做法][别人的做法]]。',
        '',
      ].join('\n'),
      'notes/技术调研.org': [
        '#+TITLE: 技术调研',
        '#+OUTPUT: 技术调研报告',
        '',
        '* 参考资料',
        '  - [[orgdown://note/资料][资料]]',
        '  - [[orgdown://journal/entry-1][那条记录]]',
        '  - 这一条指向的东西没了：[[orgdown://note/散失的资料]]',
        '',
      ].join('\n'),
    }),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

/** Seeds a workspace from a table of files, keeping the rest of the fixture. */
const seedFiles = (files: Record<string, string | Blob>): void => {
  workspaceRef.current = {
    ...(workspaceRef.current as Workspace),
    storage: createMemoryStorage(files),
  };
};

const renderBoard = (board = '技术调研', view: 'annotations' | 'canvas' = 'canvas') =>
  render(
    <MemoryRouter initialEntries={[`/notes/${board}?view=${view}`]}>
      <LocationProbe />
      <Routes>
        <Route path="/notes/:slug" element={<ClusterBoardPage />} />
      </Routes>
    </MemoryRouter>,
  );

/** Records the address so navigation can be checked without rendering another page. */
const LocationProbe = () => {
  const location = useLocation();
  locationRef.current = `${location.pathname}${location.search}${location.hash}`;
  return null;
};

it('draws a picture the board points at, named the way the link named it', async () => {
  /*
   * `F-OE-008` US5 and `ADR-0251`: a picture is material the same way a note is
   * — it is written in the board's text — and it is drawn with the same
   * renderer the timeline uses. What this measures is that the card exists, that
   * it is a picture rather than an excerpt of a file name, and that the name on
   * it is the link's own label.
   */
  Object.defineProperty(URL, 'createObjectURL', {
    value: () => 'blob:board-test',
    configurable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', { value: () => undefined, configurable: true });
  /* The workspace shell first, then the files it holds (`seedFiles` keeps it). */
  seed();
  seedFiles({
    'notes/技术调研.org': [
      '#+TITLE: 技术调研',
      '',
      '* 参考资料',
      '  - [[file:journal/attachments/a.png][去年的封面]]',
      '',
    ].join('\n'),
    'journal/attachments/a.png': new Blob(['bytes'], { type: 'image/png' }),
  });

  renderBoard();

  expect(await screen.findByText('图片')).toBeInTheDocument();
  expect(await screen.findByText('去年的封面')).toBeInTheDocument();
  const picture = await screen.findByAltText('去年的封面');
  expect(picture.tagName).toBe('IMG');
});

afterEach(() => {
  workspaceRef.current = null;
});

/*
 * The plugin store belongs to the process rather than to the page
 * (`ADR-0134`), so it is put back between tests — in `beforeEach`, because the
 * store notifies its listeners and this file's `afterEach` runs before the
 * renderer has unmounted the page.
 */
beforeEach(() => {
  vi.unstubAllGlobals();
  appPluginStore.forget();
});

/** One plugin, as the bridge describes it. */
const PLUGIN: PluginInfo = {
  id: 'word-count',
  name: '字数统计',
  version: '1.0.0',
  description: '',
  permissions: ['workspace:read'],
  enabled: true,
  triggers: ['command'],
  config: {},
  configFile: '.orgdown/plugins/word-count/config.json',
  schedule: null,
  lastRun: null,
  // A fixture declares no version requirement and matches (`ADR-0143`).
  engines: null,
  compatible: true,
};

/** A bridge that answers the plugin endpoints, and remembers what was asked. */
const stubPlugins = (
  plugins: readonly PluginInfo[],
  creates: ReadonlyArray<{ readonly path: string; readonly text: string }> = [],
  onCall?: (path: string, body: unknown) => void,
): void => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: { readonly body?: string }) => {
      const path = url.replace(/^.*\/plugins/u, '/plugins');
      const body = init?.body === undefined ? undefined : (JSON.parse(init.body) as unknown);
      onCall?.(path, body);
      const answer =
        path === '/plugins/run'
          ? { text: '产好了：594 words', writes: [], captures: [], creates }
          : { plugins };
      return { ok: true, status: 200, text: async () => JSON.stringify(answer) };
    }),
  );
};

/**
 * A pointer event that carries what a real one carries.
 *
 * jsdom implements no `PointerEvent` at all, and Testing Library's fallback
 * builds a plain `Event` — which drops every coordinate in the init, so a tap
 * would reach the canvas with nothing to measure and no button, and every
 * gesture would look like a drag. The canvas reads exactly these fields, so the
 * test writes them onto the event itself.
 *
 * @param type - Which pointer event.
 * @param at - Where the pointer is, which pointer it is, and whether a
 *   modifier was held (⌘/Ctrl/Shift open the link in a new tab).
 * @returns The event to hand to `fireEvent`.
 */
const pointerEvent = (
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  at: { readonly x: number; readonly y: number; readonly id?: number; readonly modifier?: boolean },
): Event => {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, {
    clientX: at.x,
    clientY: at.y,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    pointerId: at.id ?? 1,
    pointerType: 'mouse',
    isPrimary: true,
    metaKey: at.modifier === true,
  });
  return event;
};

/**
 * A tap, the way a browser delivers one.
 *
 * The canvas finishes its own taps (`ADR-0131` §6), which a real browser needs
 * because cancelling `pointerdown` suppresses the `click` — and jsdom needs the
 * synthetic pair for the opposite reason: it does not implement that suppression,
 * so a `userEvent.click` would fire the control **twice**. Pointer events with
 * no click are exactly what the browser sends.
 *
 * @param target - The element under the pointer.
 */
const tap = (target: Element): void => {
  fireEvent(target, pointerEvent('pointerdown', { x: 20, y: 20, id: 9 }));
  fireEvent(target, pointerEvent('pointerup', { x: 20, y: 20, id: 9 }));
};

describe('ClusterBoardPage', () => {
  it('reads the main document with the same materials as the canvas', async () => {
    seed();
    renderBoard('技术调研', 'annotations');

    const workspace = await screen.findByRole('region', { name: '引用工作区' });
    expect(within(workspace).getByLabelText('资料引用')).toBeInTheDocument();
    const material = within(workspace).getByRole('button', {
      name: '定位到资料「那条记录」',
    });

    await userEvent.setup().click(material);
    expect(material).toHaveAttribute('aria-pressed', 'true');
    expect(
      workspace.querySelector('[data-org-line][data-highlighted="true"]'),
    ).not.toBeNull();
  });

  it('selects a material by activating its line and switches to the canvas', async () => {
    seed();
    renderBoard('技术调研', 'annotations');

    const workspace = await screen.findByRole('region', { name: '引用工作区' });
    const line = within(workspace).getAllByRole('button', {
      name: '定位这一行的资料',
    })[0];
    expect(line).toBeDefined();

    await userEvent.setup().click(line as HTMLElement);
    const selected = workspace.querySelector(
      '[data-annotation-key][data-selected="true"] button',
    );
    expect(selected).toHaveAttribute('aria-pressed', 'true');

    await userEvent.setup().click(screen.getByRole('link', { name: '画布' }));
    expect(
      await screen.findByRole('application', { name: '画布' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('资料检查器')).toBeInTheDocument();
  });

  it('reads a material card like writing, not like a file', async () => {
    seed();
    /*
     * The card's excerpt is the notes list's own rule (`ADR-0144`): a material
     * whose document opens with a heading used to read `* 什么时候再看一次` —
     * markup, on a canvas, in a product whose whole claim is that the text is
     * writing. The title the card prints above is skipped too.
     */
    seedFiles({
      'notes/资料.org': [
        '#+TITLE: 资料',
        '',
        '* 资料',
        '  见 [[orgdown://note/别人的做法][别人的做法]]，重点是 =间隔重复=。',
        '',
      ].join('\n'),
      'notes/别人的做法.org': '#+TITLE: 别人的做法\n\n别人怎么做的。\n',
      'notes/技术调研.org': [
        '#+TITLE: 技术调研',
        '#+OUTPUT: 技术调研报告',
        '',
        '- [[orgdown://note/资料][资料]]',
        '',
      ].join('\n'),
      'notes/技术调研报告.org': '#+TITLE: 技术调研报告\n\n还没写。\n',
    });
    renderBoard();

    const canvas = await screen.findByRole('application', { name: '画布' });
    const card = within(canvas).getByRole('link', { name: '资料' }).closest('div');

    expect(card).not.toBeNull();
    expect(card?.textContent).toContain('见 别人的做法，重点是 间隔重复。');
    // No markup, and no repetition of the name the card already shows.
    expect(card?.textContent).not.toContain('*');
    expect(card?.textContent).not.toContain('[[orgdown://');
    // The name appears exactly once: the card's title. The body's own `* 资料`
    // line was skipped rather than repeated under it.
    expect(card?.textContent?.match(/资料/g) ?? []).toHaveLength(1);
  });

  it('draws the board, its output, and the materials the board itself cites', async () => {
    seed();
    renderBoard();

    /*
     * The board holds the references (`ADR-0132`): 资料 and 那条记录 are cards
     * because the **board** cites them, and 别人的做法 is not one even though the
     * article does — the workbench shows what it is working with, and the
     * article's own mentions are the article's business.
     */
    const canvas = await screen.findByRole('application', { name: '画布' });
    expect(within(canvas).getAllByText('文稿')).toHaveLength(2);
    expect(within(canvas).getByText('产出物')).toBeInTheDocument();
    expect(within(canvas).getByRole('link', { name: '技术调研报告' })).toBeInTheDocument();
    expect(within(canvas).getByRole('link', { name: '资料' })).toBeInTheDocument();
    expect(within(canvas).getByRole('link', { name: /读《人月神话》/ })).toBeInTheDocument();
    expect(within(canvas).queryByRole('link', { name: '别人的做法' })).not.toBeInTheDocument();
    expect(screen.getByText(/3 件资料/)).toBeInTheDocument();
  });

  it('says where the output used a material, and where the board only files it', async () => {
    seed();
    /*
     * Two true sentences, one per card (`ADR-0132` §6): the output cites 资料 in
     * 结论, so the card says 用在 and opens that section of the article; the
     * entry is only held by the board, so its card says 归在 and opens the
     * board's 参考资料.
     */
    renderBoard();

    const canvas = await screen.findByRole('application', { name: '画布' });
    expect(await within(canvas).findByRole('link', { name: '用在「结论」' })).toHaveAttribute(
      'href',
      `/notes/${encodeURIComponent('技术调研报告')}?section=${encodeURIComponent('结论')}`,
    );
    /*
     * The filing line is the card's own control (`ADR-0139`), so it is a button
     * whose label says which card it files — and it is one line per card.
     */
    expect(
      within(canvas).getAllByRole('button', { name: /归到哪一节$/u }),
    ).toHaveLength(3);
    expect(within(canvas).getByRole('button', { name: '把「资料」归到哪一节' })).toHaveTextContent(
      '归在「参考资料」',
    );
    // A reference whose target is gone is still a line on the board, so it can
    // still be filed.
    expect(
      within(canvas).getByRole('button', { name: '把「散失的资料」归到哪一节' }),
    ).toBeInTheDocument();
    // The header counts what made it into the writing.
    expect(screen.getByText(/1 件已经写进产出物/)).toBeInTheDocument();
  });

  it('draws the links among the nodes, including the output’s own', async () => {
    seed();
    renderBoard();

    const canvas = await screen.findByRole('application', { name: '画布' });
    const paths = [...canvas.querySelectorAll('path[data-edge]')].map((path) =>
      path.getAttribute('data-edge'),
    );

    // The board cites 资料 and the entry; the output cites 资料.
    expect(paths).toContain('board->note:资料');
    expect(paths).toContain('board->journal:entry-1');
    expect(paths).toContain('output->note:资料');
    // Nothing points at a node that is not on the canvas.
    expect(paths.every((path) => !path?.includes('别人的做法'))).toBe(true);
  });

  it('keeps a reference to something that is gone, and says so', async () => {
    seed();
    renderBoard();

    const canvas = await screen.findByRole('application', { name: '画布' });

    // A link the user wrote does not silently disappear from the workbench; it
    // says the target is missing, which is the same promise the link graph makes.
    expect(within(canvas).getByText('找不到这篇了')).toBeInTheDocument();
    expect(within(canvas).getByText('散失的资料')).toBeInTheDocument();
  });

  it('says how references reach the canvas when there are none', async () => {
    seed();
    seedFiles({ 'notes/空文稿.org': '#+TITLE: 空文稿\n\n什么都没引用。\n' });
    renderBoard('空文稿');

    expect(await screen.findByText(/还没有资料/)).toBeInTheDocument();
    expect(screen.getByRole('application', { name: '画布' })).toBeInTheDocument();
  });

  it('gathers by name, and takes a candidate by writing it into the board', async () => {
    seed();
    /*
     * One name, three ways to be found by it (`ADR-0126`): the board is called
     * 技术调研, 资料 is on it already, and 补充资料 carries the tag but is not —
     * so it is the one the row offers.
     */
    seedFiles({
      'notes/资料.org': '#+TITLE: 资料\n\n一份参考资料的开头。\n',
      'notes/补充资料.org': '#+TITLE: 补充资料\n\n#技术调研 的另一份材料。\n',
      'notes/技术调研报告.org': '#+TITLE: 技术调研报告\n\n还没写。\n',
      'notes/技术调研.org': [
        '#+TITLE: 技术调研',
        '#+OUTPUT: 技术调研报告',
        '',
        '见 [[orgdown://note/资料][参考资料]]。',
        '',
      ].join('\n'),
    });
    renderBoard();

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '+ 补充资料' }));

    /*
     * The card appears because the **board's text** said so — and the output,
     * which is the document that leaves the application, is not touched.
     */
    await waitFor(async () => {
      await expect(workspaceRef.current?.storage.readText('notes/技术调研.org')).resolves.toContain(
        '- [[orgdown://note/补充资料][补充资料]]',
      );
    });
    await expect(workspaceRef.current?.storage.readText('notes/技术调研报告.org')).resolves.toBe(
      '#+TITLE: 技术调研报告\n\n还没写。\n',
    );
    const canvas = screen.getByRole('application', { name: '画布' });
    expect(await within(canvas).findByRole('link', { name: '补充资料' })).toBeInTheDocument();
  });

  it('gathers into the board section the user picked', async () => {
    seed();
    seedFiles({
      'notes/补充资料.org': '#+TITLE: 补充资料\n\n#技术调研 的另一份材料。\n',
      'notes/技术调研.org': [
        '#+TITLE: 技术调研',
        '#+OUTPUT: 技术调研报告',
        '',
        '* 参考资料',
        '  别人怎么做的。',
        '',
        '* 别的问题',
        '  以后再看。',
        '',
      ].join('\n'),
    });
    renderBoard();

    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('收到'), '参考资料');
    await user.click(await screen.findByRole('button', { name: '+ 补充资料' }));

    await waitFor(async () => {
      await expect(workspaceRef.current?.storage.readText('notes/技术调研.org')).resolves.toBe(
        [
          '#+TITLE: 技术调研',
          '#+OUTPUT: 技术调研报告',
          '',
          '* 参考资料',
          '  别人怎么做的。',
          '',
          '- [[orgdown://note/补充资料][补充资料]]',
          '',
          '* 别的问题',
          '  以后再看。',
          '',
        ].join('\n'),
      );
    });
  });

  it('never offers the board to itself', async () => {
    seed();
    /*
     * A board can carry the very tag its own workbench gathers by — and then the
     * name matches the board. A card of the board inside the board is a loop, and
     * taking it would write a self-reference into the text.
     */
    seedFiles({
      'notes/技术调研.org': '#+TITLE: 技术调研\n\n#技术调研 自己也带着这个标签。\n',
    });
    renderBoard();

    expect(
      await screen.findByText(/这个名字下没有还没收进资料的文稿/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ 技术调研' })).not.toBeInTheDocument();
  });

  it('shows one card per material, however often the board cites it', async () => {
    seed();
    seedFiles({
      'notes/资料.org': '#+TITLE: 资料\n\n一份参考资料。\n',
      'notes/技术调研.org': [
        '#+TITLE: 技术调研',
        '',
        '第一句 [[orgdown://note/资料][资料]]。',
        '第二句又说一次 [[orgdown://note/资料][资料]]。',
        '',
      ].join('\n'),
    });
    renderBoard();

    expect(await screen.findByText(/1 件资料/)).toBeInTheDocument();
    const canvas = screen.getByRole('application', { name: '画布' });
    expect(within(canvas).getAllByRole('link', { name: '资料' })).toHaveLength(1);
  });

  it('names the output in the board’s own preamble', async () => {
    seed();
    seedFiles({ 'notes/技术调研.org': '#+TITLE: 技术调研\n\n* 参考资料\n' });
    renderBoard();

    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('产出物叫什么'), '第三稿{Enter}');

    // The name is a line in the file, where a person could have written it.
    await waitFor(async () => {
      await expect(workspaceRef.current?.storage.readText('notes/技术调研.org')).resolves.toBe(
        '#+TITLE: 技术调研\n#+OUTPUT: 第三稿\n\n* 参考资料\n',
      );
    });
    const canvas = await screen.findByRole('application', { name: '画布' });
    expect(await within(canvas).findByRole('link', { name: '第三稿' })).toBeInTheDocument();
  });

  it('unfolds a card’s own references and takes one onto the board', async () => {
    seed();
    /*
     * `ADR-0133`: an Org document says what it points at, so the workbench can
     * read that and offer it. 资料 cites 别人的做法 — not on the board — and taking
     * it writes the reference into the **board**, like any other take.
     */
    seedFiles({
      'notes/资料.org':
        '#+TITLE: 资料\n\n一份参考资料，见 [[orgdown://note/别人的做法][别人的做法]]。\n',
      'notes/别人的做法.org': '#+TITLE: 别人的做法\n\n别人怎么做的。\n',
      'notes/技术调研.org': [
        '#+TITLE: 技术调研',
        '',
        '- [[orgdown://note/资料][资料]]',
        '',
      ].join('\n'),
    });
    renderBoard();

    const canvas = await screen.findByRole('application', { name: '画布' });
    tap(await within(canvas).findByRole('button', { name: '展开「资料」的引用' }));

    const panel = await screen.findByRole('complementary', { name: '这条的引用' });
    // The sentence the link is in travels with the row (`ADR-0061`).
    expect(within(panel).getByText(/一份参考资料，见/)).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(within(panel).getByRole('button', { name: '收到文末' }));

    await waitFor(async () => {
      await expect(workspaceRef.current?.storage.readText('notes/技术调研.org')).resolves.toBe(
        [
          '#+TITLE: 技术调研',
          '',
          '- [[orgdown://note/资料][资料]]',
          '',
          '- [[orgdown://note/别人的做法][别人的做法]]',
          '',
        ].join('\n'),
      );
    });
    expect(await within(canvas).findByRole('link', { name: '别人的做法' })).toBeInTheDocument();
  });

  it('lets the panel follow a link, and says whether that document is on the board', async () => {
    seed();
    /*
     * `ADR-0138`: the panel is a place you can walk from, one node at a time, in
     * one column. It does not put anything on the board — following a link and
     * taking one are different acts — so a document that is not a card says so.
     */
    seedFiles({
      'notes/资料.org':
        '#+TITLE: 资料\n\n一份参考资料，见 [[orgdown://note/别人的做法][别人的做法]]。\n',
      'notes/别人的做法.org':
        '#+TITLE: 别人的做法\n\n别人怎么做的，见 [[orgdown://note/第三种做法][第三种做法]]。\n',
      'notes/第三种做法.org': '#+TITLE: 第三种做法\n\n还有第三种。\n',
      'notes/技术调研.org': ['#+TITLE: 技术调研', '', '- [[orgdown://note/资料][资料]]', ''].join('\n'),
    });
    renderBoard();

    const canvas = await screen.findByRole('application', { name: '画布' });
    // One hop: the card's own references.
    tap(await within(canvas).findByRole('button', { name: '展开「资料」的引用' }));
    const panel = await screen.findByRole('complementary', { name: '这条的引用' });
    expect(within(panel).getByText('资料 的引用')).toBeInTheDocument();
    expect(within(panel).getByText(/它自己的/u)).toBeInTheDocument();

    // The row carries the reference the window's preview layer looks for.
    expect(within(panel).getByRole('link', { name: '别人的做法' })).toHaveAttribute(
      'data-org-link',
      'orgdown://note/别人的做法',
    );

    // Two hops: follow the row.
    await userEvent.setup().click(within(panel).getByLabelText('展开「别人的做法」的引用'));

    expect(await within(panel).findByText('别人的做法 的引用')).toBeInTheDocument();
    expect(within(panel).getByText(/这篇还没收进资料/u)).toBeInTheDocument();
    // Following is not taking: nothing new on the canvas, and no card highlighted.
    expect(within(canvas).queryByRole('link', { name: '别人的做法' })).not.toBeInTheDocument();
    expect(
      within(canvas)
        .getAllByRole('button', { name: /展开.*的引用/u })
        .every((button) => button.getAttribute('aria-expanded') === 'false'),
    ).toBe(true);

    // And back to the workbench itself.
    await userEvent.setup().click(within(panel).getByRole('button', { name: '回到画布' }));
    expect(await within(panel).findByText('技术调研 的引用')).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: '回到画布' })).not.toBeInTheDocument();
  });

  it('files a material into another section by moving its line', async () => {
    seed();
    /*
     * `ADR-0139`: the card says where its line is filed, and that sentence is
     * the control. Choosing another section **moves the line** — the document is
     * the filing, so a re-file is one `moveRange`-shaped write, and the card
     * itself does not move at all.
     */
    seedFiles({
      'notes/资料.org': '#+TITLE: 资料\n\n一份参考资料。\n',
      'notes/技术调研.org': [
        '#+TITLE: 技术调研',
        '',
        '* 参考资料',
        '  - [[orgdown://note/资料][资料]]',
        '',
        '* 别人的做法',
        '  别人怎么做的。',
        '',
      ].join('\n'),
    });
    renderBoard();

    const canvas = await screen.findByRole('application', { name: '画布' });
    const trigger = await within(canvas).findByRole('button', { name: '把「资料」归到哪一节' });
    expect(trigger).toHaveTextContent('归在「参考资料」');

    // A control inside a card is reached by the canvas finishing the tap.
    tap(trigger);
    const menu = await screen.findByRole('menu', { name: '把「资料」归到哪一节' });
    // The section it is already in is not offered — nothing to do there.
    expect(
      within(menu).queryByRole('menuitem', { name: '移到「参考资料」' }),
    ).not.toBeInTheDocument();

    await userEvent.setup().click(within(menu).getByRole('menuitem', { name: '移到「别人的做法」' }));

    await waitFor(async () => {
      await expect(workspaceRef.current?.storage.readText('notes/技术调研.org')).resolves.toBe(
        [
          '#+TITLE: 技术调研',
          '',
          '* 参考资料',
          '',
          '* 别人的做法',
          '  别人怎么做的。',
          '',
          '  - [[orgdown://note/资料][资料]]',
          '',
        ].join('\n'),
      );
    });
    // The card says where it is now, and the canvas has not rearranged itself.
    expect(
      await within(canvas).findByRole('button', { name: '把「资料」归到哪一节' }),
    ).toHaveTextContent('归在「别人的做法」');
  });

  it('highlights the card being read, and nothing when it is not a card', async () => {
    seed();
    seedFiles({
      'notes/资料.org': '#+TITLE: 资料\n\n一份参考资料。\n',
      'notes/技术调研.org': ['#+TITLE: 技术调研', '', '- [[orgdown://note/资料][资料]]', ''].join('\n'),
    });
    renderBoard();

    const canvas = await screen.findByRole('application', { name: '画布' });
    const card = within(canvas).getByRole('button', { name: '展开「资料」的引用' });

    tap(card);
    expect(card).toHaveAttribute('aria-expanded', 'true');

    // A tap on the same control closes it again.
    tap(card);
    expect(card).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('complementary', { name: '这条的引用' })).not.toBeInTheDocument();
  });

  it('finishes a tap on a card link itself, and still moves the card on a drag', async () => {
    seed();
    /*
     * A card cancels `pointerdown` so that dragging it is a drag and not the
     * browser's own link-drag (`ADR-0127`) — and a cancelled `pointerdown` is a
     * browser that never fires the `click` a link navigates on. Every link on a
     * canvas card was therefore **dead to the pointer** while a programmatic
     * `.click()` worked; the probe found it with a pointer that moved two
     * pixels (`ADR-0131` §6). The canvas finishes the tap itself.
     */
    seedFiles({
      'notes/资料.org': '#+TITLE: 资料\n\n一份参考资料。\n',
      'notes/技术调研.org': '#+TITLE: 技术调研\n\n见 [[orgdown://note/资料][资料]]。\n',
    });
    renderBoard();

    const canvas = await screen.findByRole('application', { name: '画布' });
    const link = within(canvas).getByRole('link', { name: '资料' });

    fireEvent(link, pointerEvent('pointerdown', { x: 40, y: 40 }));
    fireEvent(link, pointerEvent('pointerup', { x: 40, y: 41 }));
    await waitFor(() =>
      expect(locationRef.current).toBe(`/notes/${encodeURIComponent('资料')}`),
    );
  });

  it('moves a card when the pointer travels, which is not a tap', async () => {
    seed();
    seedFiles({
      'notes/资料.org': '#+TITLE: 资料\n\n一份参考资料。\n',
      'notes/技术调研.org': '#+TITLE: 技术调研\n\n见 [[orgdown://note/资料][资料]]。\n',
    });
    renderBoard();

    const canvas = await screen.findByRole('application', { name: '画布' });
    const link = within(canvas).getByRole('link', { name: '资料' });

    fireEvent(link, pointerEvent('pointerdown', { x: 40, y: 40, id: 2 }));
    fireEvent(link, pointerEvent('pointermove', { x: 140, y: 240, id: 2 }));
    fireEvent(link, pointerEvent('pointerup', { x: 140, y: 240, id: 2 }));

    // The card moved rather than opened: the layout is view state, beside the
    // workspace (`ADR-0127`).
    expect(locationRef.current).toBe('/notes/技术调研?view=canvas');
    await waitFor(async () => {
      await expect(
        workspaceRef.current?.storage.readText('.orgdown/clusters/技术调研.json'),
      ).resolves.toContain('note:资料');
    });
  });

  it('pans when the gesture starts on the background', async () => {
    seed();
    /*
     * A workbench laid out wider than the window — a phone, or thirty materials
     * — is only readable if the background pans, and the press that reaches the
     * canvas is always the wrapper the cards live in (`ADR-0131` §7).
     */
    renderBoard();

    const canvas = await screen.findByRole('application', { name: '画布' });
    const background = canvas.firstElementChild;
    expect(background).not.toBeNull();
    const surface = background as Element;

    fireEvent(surface, pointerEvent('pointerdown', { x: 200, y: 200, id: 4 }));
    fireEvent(surface, pointerEvent('pointermove', { x: 80, y: 100, id: 4 }));
    fireEvent(surface, pointerEvent('pointerup', { x: 80, y: 100, id: 4 }));

    expect(surface.getAttribute('style')).toContain('translate(-120px, -100px)');
  });

  it('zooms the canvas, and remembers the scale beside the workspace', async () => {
    /*
     * `ADR-0137`: the scale is view state like a position, so it is written in
     * the same file — a person who zoomed a thirty-material workbench out to see
     * its shape should not have to do it again.
     */
    seed();
    seedFiles({
      'notes/资料.org': '#+TITLE: 资料\n\n一份参考资料。\n',
      'notes/技术调研.org': '#+TITLE: 技术调研\n\n见 [[orgdown://note/资料][资料]]。\n',
    });
    renderBoard();

    const canvas = await screen.findByRole('application', { name: '画布' });
    const background = canvas.firstElementChild as Element;
    expect(await within(canvas).findByLabelText('回到 100%')).toHaveTextContent('100%');

    /*
     * `tap` rather than `user.click`: a control **inside** the canvas is reached
     * by the canvas finishing the tap itself (`ADR-0131` §6), and jsdom does not
     * suppress the click a browser would — so a `user.click` here would count as
     * two presses and zoom by 1.44 (`ADR-0133` records the same fact from the
     * expand control's side).
     */
    tap(within(canvas).getByLabelText('放大'));

    expect(background.getAttribute('style')).toContain('scale(1.2)');
    expect(within(canvas).getByLabelText('回到 100%')).toHaveTextContent('120%');
    await waitFor(async () => {
      await expect(
        workspaceRef.current?.storage.readText('.orgdown/clusters/技术调研.json'),
      ).resolves.toContain('"zoom": 1.2');
    });

    // …and the label takes it back to one canvas pixel per screen pixel.
    tap(within(canvas).getByLabelText('回到 100%'));
    expect(background.getAttribute('style')).toContain('scale(1)');
  });

  it('opens at the scale the file was left at', async () => {
    seed();
    seedFiles({
      'notes/资料.org': '#+TITLE: 资料\n\n一份参考资料。\n',
      'notes/技术调研.org': '#+TITLE: 技术调研\n\n见 [[orgdown://note/资料][资料]]。\n',
      '.orgdown/clusters/技术调研.json': JSON.stringify({ version: 1, zoom: 1.5, nodes: {} }),
    });
    renderBoard();

    const canvas = await screen.findByRole('application', { name: '画布' });

    expect(await within(canvas).findByLabelText('回到 100%')).toHaveTextContent('150%');
    expect((canvas.firstElementChild as Element).getAttribute('style')).toContain('scale(1.5)');
  });

  it('leaves the scale alone when there is nothing to fit into', async () => {
    /*
     * A canvas nobody has measured is exactly what a test environment reports
     * (no layout in jsdom), and fitting into a 0×0 box would produce a scale
     * nobody could use — so the button does nothing rather than something wild.
     * The real fit is measured in a browser (`docs/guides/ui-probes.md`).
     */
    seed();
    seedFiles({
      'notes/资料.org': '#+TITLE: 资料\n\n一份参考资料。\n',
      'notes/技术调研.org': '#+TITLE: 技术调研\n\n见 [[orgdown://note/资料][资料]]。\n',
    });
    renderBoard();

    const canvas = await screen.findByRole('application', { name: '画布' });
    tap(within(canvas).getByLabelText('放大'));
    const before = (canvas.firstElementChild as Element).getAttribute('style');

    tap(within(canvas).getByLabelText('适应全部'));

    expect((canvas.firstElementChild as Element).getAttribute('style')).toBe(before);
  });

  it('moves a card in canvas pixels, so the same gesture works at any scale', async () => {
    /*
     * At 200%, a hand that travels 120 screen pixels has crossed 60 canvas
     * pixels — and the file holds canvas pixels (`ADR-0137`). Getting this wrong
     * is a card that lags behind the pointer by exactly the zoom factor.
     */
    seed();
    seedFiles({
      'notes/资料.org': '#+TITLE: 资料\n\n一份参考资料。\n',
      'notes/技术调研.org': '#+TITLE: 技术调研\n\n见 [[orgdown://note/资料][资料]]。\n',
      '.orgdown/clusters/技术调研.json': JSON.stringify({
        version: 1,
        zoom: 2,
        nodes: { 'note:资料': { x: 400, y: 200 } },
      }),
    });
    renderBoard();

    const canvas = await screen.findByRole('application', { name: '画布' });
    const link = within(canvas).getByRole('link', { name: '资料' });
    fireEvent(link, pointerEvent('pointerdown', { x: 40, y: 40, id: 6 }));
    fireEvent(link, pointerEvent('pointermove', { x: 160, y: 100, id: 6 }));
    fireEvent(link, pointerEvent('pointerup', { x: 160, y: 100, id: 6 }));

    await waitFor(async () => {
      const written = (await workspaceRef.current?.storage.readText(
        '.orgdown/clusters/技术调研.json',
      )) ?? '';
      expect(written).toContain('"x": 460');
      expect(written).toContain('"y": 230');
    });
  });

  it('composes the output from the materials, and creates it when it is missing', async () => {
    seed();
    /*
     * `ADR-0130`'s pass, aimed at the output (`ADR-0132` §5): the board names a
     * note nobody has written, so applying the pass creates it — as a draft
     * (`ADR-0027`) — and nothing is written until the user takes it (`ADR-0036`).
     */
    seedFiles({
      'notes/资料.org': '#+TITLE: 资料\n\n一份参考资料的开头。\n',
      'notes/技术调研.org': [
        '#+TITLE: 技术调研',
        '#+OUTPUT: 结题报告',
        '',
        '- [[orgdown://note/资料][资料]]',
        '',
      ].join('\n'),
    });
    const composed = [
      '* 结论',
      '  参考资料的要点在这里 [[orgdown://note/资料][资料]]。',
      '',
    ].join('\n');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ text: `写好了。\n\n\`\`\`\n${composed}\`\`\``, agent: 'codex' }),
      })),
    );
    renderBoard();

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '让 agent 编排一遍' }));
    const panel = await screen.findByRole('region', { name: '让 agent 编排一遍' });
    await user.type(within(panel).getByLabelText('修改要求'), '写成一篇调研报告{Enter}');

    // Nothing is written by asking: the review comes first (`ADR-0036`).
    await expect(
      workspaceRef.current?.storage.readText('notes/结题报告.org'),
    ).resolves.toBeNull();
    expect(await within(panel).findByText(/参考资料的要点/)).toBeInTheDocument();

    await user.click(within(panel).getByRole('button', { name: '应用选中的改动' }));

    // The output is created as a draft, with the composed body.
    await waitFor(async () => {
      await expect(workspaceRef.current?.storage.readText('notes/结题报告.org')).resolves.toBe(
        `#+TITLE: 结题报告\n#+STATUS: draft\n\n${composed.trim()}\n`,
      );
    });
  });

  it('asks the plugin the board names, and reports the file it made', async () => {
    seed();
    /*
     * `#+OUTPUT_BY:` is the one line that says the output is not something the
     * agent writes (`ADR-0141`). The board offers **that** plugin instead of the
     * agent pass, runs it over the board (the board is what says what the
     * materials are), and the application creates what it asks for
     * (`ADR-0140`) — so the row owes the user the path.
     */
    const artifact = {
      path: 'journal/attachments/字数-2026-09-16.md',
      text: '594 words',
    };
    seedFiles({
      'notes/资料.org': '#+TITLE: 资料\n\n一份参考资料的开头。\n',
      'notes/技术调研.org': [
        '#+TITLE: 技术调研',
        '#+OUTPUT: 技术调研报告',
        '#+OUTPUT_BY: word-count',
        '',
        '- [[orgdown://note/资料][资料]]',
        '',
      ].join('\n'),
    });
    const calls: { readonly path: string; readonly body: unknown }[] = [];
    stubPlugins([PLUGIN], [artifact], (path, body) => calls.push({ path, body }));
    await appPluginStore.refresh({ force: true });
    renderBoard();

    expect(await screen.findByText('由「字数统计」产出')).toBeInTheDocument();
    // The agent pass is not offered: the file says who produces this one.
    expect(screen.queryByRole('button', { name: '让 agent 编排一遍' })).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '让「字数统计」产一遍' }));

    await waitFor(() => {
      expect(calls).toContainEqual({
        path: '/plugins/run',
        // Run over the board, because the board is what holds the materials.
        body: { id: 'word-count', path: 'notes/技术调研.org' },
      });
    });
    // The application wrote the file the plugin asked for, and says so here.
    await expect(
      workspaceRef.current?.storage.readText(artifact.path),
    ).resolves.toBe(artifact.text);
    expect(await screen.findByText(/已经替它新建 1 个文件/)).toBeInTheDocument();
    expect(screen.getByText(/字数-2026-09-16\.md/)).toBeInTheDocument();
  });

  it('keeps a producer this machine does not have as a name in the file', async () => {
    seed();
    /*
     * Uninstalling a plugin is not a reason to lose the decision (`ADR-0141`):
     * the line stays, the row says which of the three facts it is, and no button
     * pretends the output can be produced — falling back to the agent pass would
     * quietly make something other than what the file says.
     */
    seedFiles({
      'notes/技术调研.org': [
        '#+TITLE: 技术调研',
        '#+OUTPUT: 结题报告',
        '#+OUTPUT_BY: word-count',
        '',
        '什么都没引用。',
        '',
      ].join('\n'),
    });
    stubPlugins([]);
    await appPluginStore.refresh({ force: true });
    renderBoard();

    expect(await screen.findByText(/这台机器上没装/u)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /产一遍/u })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '让 agent 编排一遍' })).not.toBeInTheDocument();
    // The select still shows the name the file holds, so the line does not look
    // like it was never written.
    expect(screen.getByRole('option', { name: 'word-count（没装）' })).toBeInTheDocument();
  });

  it('writes who produces the output, and takes the line away again', async () => {
    seed();
    /*
     * Naming a producer is one line in the board's own preamble, written through
     * the ordinary repository (`ADR-0141`): it travels with the file, Emacs can
     * write it, and "agent 编排" is the *absence* of the line — which is why the
     * empty option is what removes it.
     */
    seedFiles({
      'notes/技术调研.org': [
        '#+TITLE: 技术调研',
        '#+OUTPUT: 结题报告',
        '',
        '- [[orgdown://note/资料][资料]]',
        '',
      ].join('\n'),
      'notes/资料.org': '#+TITLE: 资料\n\n一份参考资料的开头。\n',
    });
    stubPlugins([PLUGIN]);
    await appPluginStore.refresh({ force: true });
    renderBoard();

    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('谁产它'), 'word-count');

    await waitFor(async () => {
      await expect(workspaceRef.current?.storage.readText('notes/技术调研.org')).resolves.toBe(
        [
          '#+TITLE: 技术调研',
          '#+OUTPUT: 结题报告',
          '#+OUTPUT_BY: word-count',
          '',
          '- [[orgdown://note/资料][资料]]',
          '',
        ].join('\n'),
      );
    });
    // The row now says who makes it, and the agent pass gives way to the plugin.
    expect(await screen.findByText('由「字数统计」产出')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('谁产它'), '');

    await waitFor(async () => {
      await expect(workspaceRef.current?.storage.readText('notes/技术调研.org')).resolves.toBe(
        [
          '#+TITLE: 技术调研',
          '#+OUTPUT: 结题报告',
          '',
          '- [[orgdown://note/资料][资料]]',
          '',
        ].join('\n'),
      );
    });
    expect(screen.queryByText('由「字数统计」产出')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '让 agent 编排一遍' })).toBeInTheDocument();
  });

  it('reads the canvas by section, and lets a moved card take the arrangement back', async () => {
    seed();
    seedFiles({
      'notes/资料.org': '#+TITLE: 资料\n\n一份参考资料的开头。\n',
      'notes/别人的做法.org': '#+TITLE: 别人的做法\n\n别人怎么做的。\n',
      'notes/技术调研报告.org': '#+TITLE: 技术调研报告\n\n还没写。\n',
      'notes/技术调研.org': [
        '#+TITLE: 技术调研',
        '#+OUTPUT: 技术调研报告',
        '',
        '开头就引了 [[orgdown://note/资料][资料]]。',
        '',
        '* 参考资料',
        '  - [[orgdown://note/别人的做法][别人的做法]]',
        '',
      ].join('\n'),
    });
    renderBoard();
    const user = userEvent.setup();
    const canvas = await screen.findByRole('application', { name: '画布' });

    /*
     * Arranging by section is a way of looking (`ADR-0285`): the material above
     * every heading has nowhere else to stand, so it waits in a lane of its own
     * instead of being filed into the first section by accident.
     */
    expect(within(canvas).queryByText('还没放进正文')).toBeNull();
    const toggle = screen.getByRole('button', { name: '按章节排列' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(within(canvas).getByText('还没放进正文')).toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(within(canvas).queryByText('还没放进正文')).toBeNull();
  });

  it('offers the citation in the form the text writes it', async () => {
    seed();
    const user = userEvent.setup();
    const originalClipboard = navigator.clipboard;
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });

    renderBoard('技术调研', 'annotations');
    const workspace = await screen.findByRole('region', { name: '引用工作区' });
    await user.click(within(workspace).getByRole('button', { name: '定位到资料「资料」' }));
    await user.click(screen.getByRole('link', { name: '画布' }));

    const inspector = await screen.findByLabelText('资料检查器');
    await user.click(within(inspector).getByRole('button', { name: '复制引文' }));

    // A reader quotes a material by pasting the reference, not by retyping it.
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('orgdown://note/资料');
    });
    expect(within(inspector).getByRole('button', { name: '已复制' })).toBeInTheDocument();

    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: originalClipboard });
  });
});
