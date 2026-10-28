import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import {
  appendJournalEntry,
  createJournalEntry,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import { formatJournalDay, toLocalDay } from '@/shared/lib/date/format-captured-at';
import type { Workspace } from '@/app/providers/workspace-context';
import DiscoverPanel from './DiscoverPanel';

const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));

vi.mock('@/app/providers/workspace-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/providers/workspace-context')>();
  return {
    ...actual,
    useWorkspace: () => {
      if (workspaceRef.current === null) {
        throw new Error('Test must set a workspace before rendering.');
      }
      return workspaceRef.current;
    },
  };
});

/** A day relative to the machine's today; the streak is counted against it. */
const dayOffset = (offset: number): string => {
  const date = new Date(`${toLocalDay(new Date())}T00:00:00`);
  date.setDate(date.getDate() + offset);
  return toLocalDay(date);
};

/** Writes one entry into the bucket its day belongs to. */
const withEntries = (
  entries: readonly { readonly day: string; readonly content: string }[],
): void => {
  const files: Record<string, string> = {};

  entries.forEach((entry, index) => {
    const [year, month, date] = entry.day.split('-').map(Number);
    const at = new Date(year, month - 1, date, 9, 0);
    const draft = createJournalEntry(entry.content, { id: `entry-${index}`, now: at.toISOString() });
    if (draft === null) {
      throw new Error('Fixture content must not be empty.');
    }
    const bucket = resolveJournalBucket(at, 'weekly');
    files[bucket.path] = appendJournalEntry(files[bucket.path] ?? '', draft, bucket);
  });

  workspaceRef.current = {
    storage: createMemoryStorage(files),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

/**
 * The file a day's entries live in.
 *
 * A test that reads a bucket must ask *which* bucket the day it wrote belongs
 * to: a week is a file (`ADR-0007`), so two entries a day apart are one file on
 * six days a week and two on the seventh (`ADR-0253` — this file had read
 * "today's" file and called the other day's entry missing, which fails every
 * Monday).
 *
 * @param day - Local day, `YYYY-MM-DD`.
 * @returns The bucket's path.
 */
const bucketOf = (day: string): string => {
  const [year, month, date] = day.split('-').map(Number);
  return resolveJournalBucket(new Date(year, month - 1, date, 9, 0), 'weekly').path;
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <DiscoverPanel />
    </MemoryRouter>,
  );

/** Answers the agent bridge with a canned response, one per call. */
const stubBridge = (bodies: readonly unknown[]) => {
  let call = 0;
  const fetchMock = vi.fn(async () => {
    const body = bodies[Math.min(call, bodies.length - 1)];
    call += 1;
    return { ok: true, status: 200, text: async () => JSON.stringify(body) };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('DiscoverPanel', () => {
  it('carries its own way back, because the rail is hidden on a phone', async () => {
    withEntries([{ day: dayOffset(0), content: '今天的一条' }]);
    renderPage();

    // The way in is the insight card, which lives in the rail — and on a narrow
    // screen the rail is not there at all.
    // The timeline's own address (`ADR-0026`), so it means the same thing
    // whichever surface the start address is showing.
    expect(await screen.findByRole('link', { name: '回到随记' })).toHaveAttribute(
      'href',
      '/timeline',
    );
  });

  it('counts what the workspace holds, and how long the run is', async () => {
    withEntries([
      { day: dayOffset(-1), content: '昨天的一条' },
      { day: dayOffset(0), content: '今天的一条 #work' },
    ]);
    renderPage();

    const totals = await screen.findByRole('region', { name: '累计' });
    /*
     * A metric band belongs to the page sheet. This is the regression that
     * matters: a future style pass must not turn the statistics back into a
     * grid of independent cards.
     */
    expect(totals).toHaveClass('border-y', 'border-border-toolbar');
    expect(totals).not.toHaveClass('shadow-card');
    expect(totals).not.toHaveClass('bg-panel-surface');
    // 昨天的一条 (5) + 今天的一条 #work (10, whitespace excluded).
    expect(totals).toHaveTextContent(/2\s*条目/);
    expect(totals).toHaveTextContent(/2\s*记录天数/);
    expect(totals).toHaveTextContent(/15\s*字数/);
    // Two days in a row, and today is one of them.
    expect(totals).toHaveTextContent(/2\s*连续天数/);
    for (const surface of document.querySelectorAll('[data-content-surface]')) {
      expect(surface).not.toHaveClass('shadow-card');
      expect(surface).not.toHaveClass('bg-panel-surface');
      expect(surface).not.toHaveClass('rounded-[var(--app-panel-radius)]');
    }
  });

  it('draws one square per day and says what the grid means', async () => {
    withEntries([{ day: dayOffset(0), content: '今天的一条' }]);
    renderPage();

    const grid = await screen.findByRole('img', { name: /最近 20 周的写作情况：1 天有记录/ });
    // 20 weeks of seven days: the week is drawn whole, ragged edges and all.
    expect(grid.querySelectorAll('[data-day]')).toHaveLength(20 * 7);
    expect(screen.getByTitle(`${dayOffset(0)} · 1 条`)).toBeInTheDocument();
  });

  it('lists the tags it found, and makes them searchable', async () => {
    withEntries([{ day: dayOffset(0), content: '今天的一条 #work' }]);
    renderPage();

    const tags = await screen.findByRole('region', { name: '常用标签' });
    // A tag that cannot be followed is a label, not a tag.
    expect(within(tags).getByRole('link', { name: /#work/ })).toHaveAttribute(
      'href',
      '/?q=tag%3Awork',
    );
  });

  it('nests a namespace, and the parent says what following it finds', async () => {
    withEntries([
      { day: dayOffset(0), content: '今天读了 #读书/技术，还有 #读书/方法' },
      { day: dayOffset(1), content: '接着读 #读书/技术' },
    ]);
    renderPage();

    const tags = await screen.findByRole('region', { name: '常用标签' });
    /*
     * The vocabulary is a tree (`F-OE-010`): the namespace nobody wrote is still
     * a row, and its number is what `tag:读书` finds — the three entries under it.
     */
    const namespace = within(tags).getByRole('link', { name: /#读书/ });
    expect(namespace).toHaveAttribute('href', '/?q=tag%3A%E8%AF%BB%E4%B9%A6');
    expect(namespace).toHaveTextContent('3 处');

    // A child row shows its own segment, and finds only itself.
    const child = within(tags).getByRole('link', { name: /#技术/ });
    expect(child).toHaveAttribute('href', '/?q=tag%3A%E8%AF%BB%E4%B9%A6%2F%E6%8A%80%E6%9C%AF');
    expect(child).toHaveTextContent('2 处');
  });

  it('closes a namespace without losing it', async () => {
    withEntries([{ day: dayOffset(0), content: '今天读了 #读书/技术' }]);
    const user = userEvent.setup();
    renderPage();

    const tags = await screen.findByRole('region', { name: '常用标签' });
    await user.click(within(tags).getByRole('button', { name: '收起：#读书' }));

    // The row stays, the words under it go: a closed folder is still a folder.
    expect(within(tags).getByRole('link', { name: /#读书/ })).toBeInTheDocument();
    expect(within(tags).queryByRole('link', { name: /#技术/ })).not.toBeInTheDocument();

    await user.click(within(tags).getByRole('button', { name: '展开：#读书' }));
    expect(within(tags).getByRole('link', { name: /#技术/ })).toBeInTheDocument();
  });

  it('renames a tag across the workspace, and says what it changed', async () => {
    withEntries([{ day: dayOffset(0), content: '今天读了 #读书/技术' }]);
    const user = userEvent.setup();
    renderPage();

    const tags = await screen.findByRole('region', { name: '常用标签' });
    await user.click(within(tags).getByRole('button', { name: '标签操作：读书/技术' }));
    await user.click(screen.getByRole('menuitem', { name: '重命名…' }));

    const input = await screen.findByLabelText('新的标签名');
    await user.clear(input);
    await user.type(input, '阅读/技术');
    await user.click(screen.getByRole('button', { name: '改写' }));

    /*
     * A tag is a word in the files, so renaming one rewrites the file that
     * carries it — and the page says how much it touched.
     */
    await waitFor(async () => {
      const buckets = (await workspaceRef.current?.storage.list('journal')) ?? [];
      await expect(
        workspaceRef.current?.storage.readText(buckets[0] as string),
      ).resolves.toContain('#阅读/技术');
    });
    expect(screen.getByRole('status')).toHaveTextContent('已把 #读书/技术 改名为 #阅读/技术');
  });

  it('merges one tag into another, across the files that carry it', async () => {
    withEntries([
      { day: dayOffset(0), content: '今天读了 #读书/技术' },
      { day: dayOffset(-1), content: '一点方法 #方法' },
    ]);
    const user = userEvent.setup();
    renderPage();

    const tags = await screen.findByRole('region', { name: '常用标签' });
    await user.click(within(tags).getByRole('button', { name: '标签操作：读书/技术' }));
    await user.click(screen.getByRole('menuitem', { name: '合并到…' }));

    // The target is another tag the workspace already has, so the two vocables
    // become one rather than a third.
    await user.click(await screen.findByRole('button', { name: /#方法/ }));

    const storage = workspaceRef.current?.storage;
    await waitFor(async () => {
      const text = (await storage?.readText(bucketOf(dayOffset(0)))) ?? '';
      // The entry that carried the other tag is the one that changed…
      expect(text).toContain('#方法');
      expect(text).not.toContain('#读书/技术');
    });
    /*
     * …and the file holding the tag it was merged *into* is untouched: merging
     * rewrites the entries that carry the source, and the target's own entries
     * are already what they should be. Reading "the first file in the folder"
     * said this by accident on six days a week and not at all on Mondays.
     */
    expect(await storage?.readText(bucketOf(dayOffset(-1)))).toContain('一点方法 #方法');
    expect(screen.getByRole('status')).toHaveTextContent('已把 #读书/技术 并入 #方法');
  });

  it('says what to do when nothing has been written', async () => {
    withEntries([]);
    renderPage();

    expect(await screen.findByText(/还没有记录/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '累计' })).not.toBeInTheDocument();
  });
});

describe('what is worth going back to', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** One entry written long ago and left alone, and one with unfinished work. */
  const withSomethingToRevisit = () =>
    withEntries([
      { day: dayOffset(-40), content: '一个当时没想明白的想法' },
      { day: dayOffset(-20), content: '装修清单\n- [ ] 订窗帘' },
    ]);

  it('answers before an agent is asked, because the rules are the program’s own', async () => {
    withSomethingToRevisit();
    renderPage();

    const section = await screen.findByRole('region', { name: '值得重温' });

    // Both rules speak for themselves: what was never used, and what still has
    // work in it.
    expect(within(section).getByText('一个当时没想明白的想法')).toBeInTheDocument();
    expect(within(section).getByText(/40 天没动过，也没有任何地方指向它/)).toBeInTheDocument();
    expect(within(section).getByText('装修清单')).toBeInTheDocument();
    expect(within(section).getByText(/20 天前写的，里面还有 1 件事没做完/)).toBeInTheDocument();
  });

  it('lets the agent choose among them, and says which agent did', async () => {
    const user = userEvent.setup();
    withSomethingToRevisit();
    stubBridge([
      {
        text: JSON.stringify({
          picks: [{ id: 'journal:entry-0', why: '这是那个想法的第一版' }],
        }),
        agent: 'codex',
      },
    ]);
    renderPage();

    const section = await screen.findByRole('region', { name: '值得重温' });
    await user.click(within(section).getByRole('button', { name: '让 agent 挑一挑' }));

    /*
     * The judgement is dated (`ADR-0166`): it outlives the page now, so the line
     * says when it was made — a "worth a look" from three weeks ago is a
     * different claim from the same sentence said this morning.
     */
    const today = formatJournalDay(toLocalDay(new Date()));
    expect(
      await within(section).findByText(new RegExp(`由 codex 挑出 1 条 · ${today} 挑的`, 'u')),
    ).toBeInTheDocument();
    expect(within(section).getByText('这是那个想法的第一版')).toBeInTheDocument();
  });


  it('writes a task for one suggestion into today, linking what it is about', async () => {
    /*
     * `F-IA-005` AC31's second half: acting on a suggestion leaves a trace in
     * the user's own files (`ADR-0074`) — a `- [ ]` in today's entry that points
     * at the document, so the thing to do and the thing it is about are in the
     * same line. There is deliberately no "mark as read": a glance is not
     * something the notes can say.
     */
    const user = userEvent.setup();
    withSomethingToRevisit();
    renderPage();

    const section = await screen.findByRole('region', { name: '值得重温' });
    await user.click(
      within(section).getByRole('button', { name: '加进待办：装修清单' }),
    );

    expect(await screen.findByRole('status')).toHaveTextContent('已加进今天的待办。');
    // The entry the capture wrote, in the bucket the journal layout names.
    const [year, month, date] = dayOffset(0).split('-').map(Number);
    const today = resolveJournalBucket(new Date(year, month - 1, date, 9, 0), 'weekly').path;
    const text = await workspaceRef.current?.storage.readText(today);
    expect(text).toContain('- [ ] 重看');
    expect(text).toContain('装修清单');
  });

  it('drops a pick that names something it never sent', async () => {
    const user = userEvent.setup();
    withSomethingToRevisit();
    stubBridge([
      {
        text: JSON.stringify({
          picks: [{ id: 'journal:invented', why: '编的' }],
        }),
        agent: 'codex',
      },
    ]);
    renderPage();

    const section = await screen.findByRole('region', { name: '值得重温' });
    await user.click(within(section).getByRole('button', { name: '让 agent 挑一挑' }));

    // A card the user cannot open is worse than no card: the answer is read as
    // data, and this one named nothing that was sent.
    expect(await within(section).findByText('它看了一圈，觉得这次没有值得回头的。')).toBeInTheDocument();
    expect(within(section).queryByText('编的')).not.toBeInTheDocument();
  });

  it('keeps the judgement beside the workspace, so the next visit owes nothing', async () => {
    /*
     * `ADR-0166`, and the complaint it answers: the answer lived in a
     * `useState`, so leaving the page threw it away and coming back spent the
     * user's agent on the same list again. Now the judgement is written down,
     * and the second visit shows it **without asking**.
     */
    const user = userEvent.setup();
    withSomethingToRevisit();
    const fetchMock = stubBridge([
      {
        text: JSON.stringify({
          picks: [{ id: 'journal:entry-0', why: '这是那个想法的第一版' }],
        }),
        agent: 'codex',
      },
    ]);
    const first = renderPage();

    const section = await screen.findByRole('region', { name: '值得重温' });
    await user.click(within(section).getByRole('button', { name: '让 agent 挑一挑' }));
    expect(await within(section).findByText(/由 codex 挑出 1 条/u)).toBeInTheDocument();
    // One ask, whatever else the page does.
    const asked = fetchMock.mock.calls.length;
    first.unmount();

    // The same workspace, opened again.
    renderPage();
    const again = await screen.findByRole('region', { name: '值得重温' });

    expect(await within(again).findByText('这是那个想法的第一版')).toBeInTheDocument();
    expect(within(again).getByText(/由 codex 挑出 1 条 · .* 挑的/u)).toBeInTheDocument();
    // And the button offers a second opinion rather than the first one.
    expect(within(again).getByRole('button', { name: '再挑一次' })).toBeInTheDocument();
    expect(fetchMock.mock.calls.length).toBe(asked);
  });

  it('does not show a remembered pick the rules no longer find', async () => {
    /*
     * A judgement is about a workspace that keeps being written in: a card whose
     * reason no longer holds ("nothing points at it… a month old") is a sentence
     * about something that has since been dealt with. The document is looked for
     * among the rules' own candidates — the same list the agent was shown — so
     * the section falls back to what the workspace can still see, and its button
     * stops claiming an answer it is not showing.
     */
    withSomethingToRevisit();
    const storage = workspaceRef.current?.storage as Workspace['storage'];
    await storage.writeText(
      '.orgdown/revisits.json',
      `${JSON.stringify({
        version: 1,
        at: new Date().toISOString(),
        agent: 'codex',
        picks: [{ id: 'journal:gone', why: '早就处理掉了' }],
      })}\n`,
    );
    renderPage();

    const section = await screen.findByRole('region', { name: '值得重温' });
    // Nothing about the missing document is shown…
    await waitFor(() => {
      expect(within(section).queryByText('早就处理掉了')).not.toBeInTheDocument();
    });
    // …and the section is back to the rules' own list.
    expect(within(section).getByRole('button', { name: '让 agent 挑一挑' })).toBeInTheDocument();
  });

  it('says when there is nothing old enough to go back to', async () => {
    withEntries([{ day: dayOffset(0), content: '今天刚写下的' }]);
    renderPage();

    const section = await screen.findByRole('region', { name: '值得重温' });
    expect(
      within(section).getByText(/最近写下的东西都还用着，或者还不到回头看的年纪/),
    ).toBeInTheDocument();
  });

  it('lets the agent propose a hierarchy, and writes it only when accepted', async () => {
    /*
     * `F-IA-002` US5 / `F-OE-010` (`ADR-0087`): the program says which tags are
     * still flat, the agent reads them, and the **user's hand** writes — a card is
     * an offer, and accepting it is one action (`ADR-0016`).
     */
    const day = dayOffset(0);
    withEntries([
      { day, content: '今天读了 #技术' },
      { day: dayOffset(-1), content: '又想想 #方法' },
    ]);
    stubBridge([
      {
        text: JSON.stringify({
          groups: [{ name: '读书', ids: ['技术', '方法'], why: '都在讲读同一类东西' }],
        }),
        agent: 'codex',
      },
    ]);
    const user = userEvent.setup();
    renderPage();

    const section = await screen.findByRole('region', { name: '层级建议' });
    await user.click(within(section).getByRole('button', { name: /提一提层级/ }));
    expect(await within(section).findByText('#读书')).toBeInTheDocument();

    /*
     * Two days, and therefore possibly two files: each rename lands in the file
     * that holds the entry it is about, so the assertions ask per day rather
     * than assuming one bucket holds both (`ADR-0253`).
     */
    const todayBucket = bucketOf(day);
    const yesterdayBucket = bucketOf(dayOffset(-1));
    const storage = workspaceRef.current?.storage;
    // Nothing has been written yet: the card is an offer (`ADR-0036`).
    await expect(storage?.readText(todayBucket)).resolves.not.toContain('#读书/技术');
    if (yesterdayBucket !== todayBucket) {
      await expect(storage?.readText(yesterdayBucket)).resolves.not.toContain('#读书/方法');
    }

    await user.click(within(section).getByRole('button', { name: '就这样' }));

    await waitFor(async () => {
      await expect(storage?.readText(todayBucket)).resolves.toContain('#读书/技术');
    });
    await expect(storage?.readText(yesterdayBucket)).resolves.toContain('#读书/方法');
    expect(await screen.findByRole('status')).toHaveTextContent(/已把 2 个标签归到 #读书/);
  });
});

describe('themes nobody has named yet', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Three entries in one month that keep using the same word, and no tag. */
  const withSomethingEmerging = () =>
    withEntries([
      { day: dayOffset(-2), content: '在读一本讲间隔重复的书' },
      { day: dayOffset(-5), content: '间隔重复比临时抱佛脚省力' },
      { day: dayOffset(-9), content: '把间隔重复写进了周复盘' },
    ]);

  it('counts the word before anybody is asked, and shows the evidence', async () => {
    withSomethingEmerging();
    renderPage();

    const section = await screen.findByRole('region', { name: '还没有名字的主题' });

    // The count is the program's, and it says so: what is shown is a word in
    // several documents, not a claim about what those documents mean.
    expect(
      within(section).getByText(/你反复写到「重复」，3 篇记录里都有它/),
    ).toBeInTheDocument();
    // The title and the line under it both carry the words, which is the point:
    // the card shows the documents themselves.
    expect(within(section).getAllByText(/在读一本讲间隔重复的书/)).not.toHaveLength(0);
    expect(within(section).getAllByText(/它还没有名字/)).not.toHaveLength(0);
  });

  it('does not offer a word the workspace already uses as a tag', async () => {
    withEntries([
      { day: dayOffset(-2), content: '间隔重复 #间隔重复' },
      { day: dayOffset(-5), content: '又想到间隔重复 #间隔重复' },
      { day: dayOffset(-9), content: '间隔重复的第三种用法 #间隔重复' },
    ]);
    renderPage();

    const section = await screen.findByRole('region', { name: '还没有名字的主题' });

    // The rule is the point of the feature: a word that already has a name is
    // not what a user is asking to have named.
    expect(within(section).queryByText(/「间隔重复」/)).not.toBeInTheDocument();
    expect(within(section).getByText(/「重复」/)).toBeInTheDocument();
  });

  it('lets the user keep the name the agent suggested, and writes it', async () => {
    const user = userEvent.setup();
    withSomethingEmerging();
    const storage = (workspaceRef.current as Workspace).storage;
    stubBridge([
      {
        text: JSON.stringify({
          themes: [{ id: '重复', name: '间隔重复', why: '你一直在琢磨复习的节奏' }],
        }),
        agent: 'codex',
      },
    ]);
    renderPage();

    const section = await screen.findByRole('region', { name: '还没有名字的主题' });
    await user.click(within(section).getByRole('button', { name: '让 agent 起个名字' }));

    /*
     * Dated, because the naming outlives the page now (`ADR-0174`): the line says
     * when it was made either way, so this visit's answer and a remembered one
     * read as the same kind of statement.
     */
    expect(
      await within(section).findByText(
        new RegExp(`由 codex 看出 1 个 · ${formatJournalDay(toLocalDay(new Date()))} 起的名字`, 'u'),
      ),
    ).toBeInTheDocument();
    expect(within(section).getByText('你一直在琢磨复习的节奏')).toBeInTheDocument();
    expect(within(section).getByLabelText('「重复」的标签名')).toHaveValue('间隔重复');

    await user.click(within(section).getByRole('button', { name: '打上标签' }));

    /*
     * One batch, one tag, one undo step — and the tag is in the files, on the
     * line the record is: the same edit the timeline makes when one suggested
     * tag is accepted.
     */
    await waitFor(async () => {
      const buckets = (await storage.list('journal')) ?? [];
      const text = (await storage.readText(buckets[0] as string)) ?? '';
      expect(text).toContain('#间隔重复');
    });
    expect(await within(section).findByRole('status')).toHaveTextContent(
      /已给 3 条记录打上 #间隔重复（可一次撤销）/,
    );
  });

  it('stops offering a word the user has said no to, and can take it back', async () => {
    const user = userEvent.setup();
    withSomethingEmerging();
    const storage = (workspaceRef.current as Workspace).storage;
    renderPage();

    const section = await screen.findByRole('region', { name: '还没有名字的主题' });
    await user.click(within(section).getByRole('button', { name: '标为不相关：重复' }));

    /*
     * Workspace-wide, so the key has no target: a word the user does not want
     * named is not wanted named anywhere (`ADR-0074`).
     */
    await waitFor(async () => {
      await expect(storage.readText('.orgdown/ai/feedback.json')).resolves.toContain(
        'emerging-themes',
      );
    });
    expect(await within(section).findByText(/不会再出现在这里/)).toBeInTheDocument();
    expect(within(section).queryByText(/你反复写到「重复」/)).not.toBeInTheDocument();

    // And the verdict is the user's to take back.
    await user.click(within(section).getByRole('button', { name: '撤销' }));
    expect(await within(section).findByText(/你反复写到「重复」/)).toBeInTheDocument();
  });

  it('shows the name a previous visit was given, without asking again', async () => {
    /*
     * `ADR-0174`: the naming used to live in a `useState`, so leaving the page
     * bought the same reading twice. It is kept beside the workspace now, and a
     * second visit finds it — with the date it was made, because a naming is
     * about a workspace that keeps being written in.
     *
     * The day it was made is counted back from the machine's today rather than
     * written down: a naming older than `THEME_MEMORY_DAYS` is dropped on read,
     * so a fixed date would make this a test that goes red a month after it was
     * written (`ADR-0254`).
     */
    withSomethingEmerging();
    const storage = (workspaceRef.current as Workspace).storage;
    const namedDay = dayOffset(-3);
    const at = new Date(`${namedDay}T10:00:00`).toISOString();
    await storage.writeText(
      '.orgdown/themes.json',
      `${JSON.stringify({
        version: 1,
        entries: {
          workspace: {
            at,
            agent: 'codex',
            readCount: 1,
            rows: [{ id: '重复', name: '间隔重复', why: '你一直在琢磨复习的节奏' }],
          },
        },
      })}\n`,
    );
    const fetchMock = stubBridge([{ text: '{}', agent: 'codex' }]);
    renderPage();

    const section = await screen.findByRole('region', { name: '还没有名字的主题' });
    expect(
      await within(section).findByText(
        new RegExp(`由 codex 看出 1 个 · ${formatJournalDay(namedDay)} 起的名字`, 'u'),
      ),
    ).toBeInTheDocument();
    expect(within(section).getByLabelText('「重复」的标签名')).toHaveValue('间隔重复');
    expect(within(section).getByRole('button', { name: '再想一次' })).toBeInTheDocument();
    // The whole point: nobody was asked.
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the remembered names whose words the rules still count, and drops the rest', async () => {
    /*
     * The judgement is kept; the facts are today's (`ADR-0170`'s rule, applied
     * to naming). A word that has fallen out of the window is no longer a
     * candidate, so a name for it would be a sentence about writing that has
     * since moved on — the section goes back to its own list instead.
     */
    withSomethingEmerging();
    const storage = (workspaceRef.current as Workspace).storage;
    await storage.writeText(
      '.orgdown/themes.json',
      `${JSON.stringify({
        version: 1,
        entries: {
          workspace: {
            at: new Date().toISOString(),
            agent: 'codex',
            readCount: 1,
            rows: [
              { id: '重复', name: '间隔重复', why: '这条还在' },
              { id: '早就没人写的词', name: '旧主题', why: '那时的想法' },
            ],
          },
        },
      })}\n`,
    );
    renderPage();

    const section = await screen.findByRole('region', { name: '还没有名字的主题' });
    // The one that still holds is shown…
    expect(
      await within(section).findByText(
        new RegExp(`由 codex 看出 1 个 · ${formatJournalDay(toLocalDay(new Date()))} 起的名字`, 'u'),
      ),
    ).toBeInTheDocument();
    expect(within(section).getByLabelText('「重复」的标签名')).toHaveValue('间隔重复');
    // …and the one whose word fell out of the window is not.
    expect(within(section).queryByDisplayValue('旧主题')).not.toBeInTheDocument();
    expect(within(section).queryByText('那时的想法')).not.toBeInTheDocument();
    expect(
      within(section).getByRole('button', { name: '再想一次' }),
    ).toBeInTheDocument();
  });

  it('says so when the words do not add up to anything', async () => {
    withEntries([{ day: dayOffset(-2), content: '东一句' }, { day: dayOffset(-3), content: '西一句' }]);
    renderPage();

    const section = await screen.findByRole('region', { name: '还没有名字的主题' });
    expect(within(section).getByText(/写下的东西还各说各的/)).toBeInTheDocument();
  });
});
