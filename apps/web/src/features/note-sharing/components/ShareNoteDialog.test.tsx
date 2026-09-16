import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ShareNoteDialog from './ShareNoteDialog';

/**
 * Answers the service with whatever the current state is.
 *
 * A getter rather than a value: the dialog asks again after every change, and a
 * stub frozen at the first answer would test a service that ignores requests.
 *
 * @param current - Returns the state as it stands now.
 * @param onCall - Called with each request body, to assert what was asked.
 */
const stubService = (current: () => unknown, onCall?: (body: unknown) => void) => {
  const fetchMock = vi.fn(async (_url: string, init?: { readonly body?: string }) => {
    if (init?.body !== undefined) {
      onCall?.(JSON.parse(init.body) as unknown);
    }
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify(current()),
    };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const openDialog = () =>
  render(<ShareNoteDialog open slug="reading" title="Reading notes" onClose={vi.fn()} />);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ShareNoteDialog', () => {
  it('publishes the note, and says what the address means', async () => {
    const calls: unknown[] = [];
    let state = {
      links: [] as unknown[],
      lan: { enabled: false, address: null },
    };
    stubService(() => state, (body) => {
      calls.push(body);
      state = {
        links: [
          {
            slug: 'reading',
            createdAt: '2026-09-15T10:00:00.000Z',
            expiresAt: null,
            locked: false,
            indexable: false,
            url: 'http://127.0.0.1:5174/share/abc/reading',
          },
        ],
        lan: { enabled: false, address: null },
      };
    });

    const user = userEvent.setup();
    openDialog();

    // Nothing is published yet, and the dialog explains what would happen.
    expect(await screen.findByText(/只读/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '创建分享链接' }));

    expect(calls).toEqual([{ slug: 'reading', lan: false }]);
    expect(await screen.findByText('http://127.0.0.1:5174/share/abc/reading')).toBeInTheDocument();
  });

  it('leaves the page out of search results unless the publisher says otherwise', async () => {
    const calls: unknown[] = [];
    let state: unknown = {
      links: [
        {
          slug: 'reading',
          createdAt: '2026-09-15T10:00:00.000Z',
          expiresAt: null,
          locked: false,
          indexable: false,
          url: 'http://127.0.0.1:5174/share/abc/reading',
        },
      ],
      lan: { enabled: false, address: null },
    };
    stubService(() => state, (body) => {
      calls.push(body);
      state = {
        links: [
          {
            slug: 'reading',
            createdAt: '2026-09-15T10:00:00.000Z',
            expiresAt: null,
            locked: false,
            indexable: (body as { readonly indexable?: boolean }).indexable === true,
            url: 'http://127.0.0.1:5174/share/abc/reading',
          },
        ],
        lan: { enabled: false, address: null },
      };
    });

    const user = userEvent.setup();
    openDialog();

    /*
     * Being found is a different question from being reachable (`ADR-0066`), and
     * the default is the private one: the address *is* the secret.
     */
    const toggle = await screen.findByLabelText(/允许搜索引擎收录/);
    expect(toggle).not.toBeChecked();

    await user.click(toggle);

    expect(calls).toEqual([{ slug: 'reading', indexable: true }]);
    await waitFor(() => expect(screen.getByLabelText(/允许搜索引擎收录/)).toBeChecked());
  });

  it('offers the network switch, and takes the link back', async () => {
    const calls: unknown[] = [];
    let state: unknown = {
      links: [
        {
          slug: 'reading',
          createdAt: '2026-09-15T10:00:00.000Z',
          expiresAt: null,
          locked: false,
          indexable: false,
          url: 'http://127.0.0.1:5174/share/abc/reading',
        },
      ],
      lan: { enabled: false, address: '192.168.1.9' },
    };
    stubService(() => state, (body) => {
      calls.push(body);
      const asked = body as { readonly lan?: boolean };
      // A revoke names no switch; a switch change names one and keeps the link.
      state =
        asked.lan === undefined
          ? { links: [], lan: { enabled: false, address: null } }
          : {
              links: [
                {
                  slug: 'reading',
                  createdAt: '2026-09-15T10:00:00.000Z',
                  url: 'http://127.0.0.1:5174/share/abc/reading',
                  expiresAt: null,
                  locked: false,
                  indexable: false,
                  ...(asked.lan ? { lanUrl: 'http://192.168.1.9:5174/share/abc/reading' } : {}),
                },
              ],
              lan: { enabled: asked.lan, address: '192.168.1.9' },
            };
    });

    const user = userEvent.setup();
    openDialog();

    /*
     * The switch is the workspace's, not the note's (`ADR-0050`), so turning it
     * on is the same decision as letting a phone read the calendar — and the
     * dialog says so rather than pretending it is per note.
     */
    await user.click(await screen.findByLabelText(/允许局域网访问/));
    expect(calls).toEqual([{ slug: 'reading', lan: true }]);
    // The address handed out becomes the one a phone on the same network can
    // open — the local one would not resolve there.
    expect(await screen.findByText('http://192.168.1.9:5174/share/abc/reading')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '停止分享（这个地址立刻失效）' }));
    expect(calls).toEqual([{ slug: 'reading', lan: true }, { slug: 'reading' }]);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '创建分享链接' })).toBeInTheDocument();
    });
  });


  it('closes the link on a date, and puts a password on it', async () => {
    const calls: unknown[] = [];
    let state: unknown = {
      links: [
        {
          slug: 'reading',
          createdAt: '2026-09-15T10:00:00.000Z',
          expiresAt: null,
          locked: false,
          url: 'http://127.0.0.1:5174/share/abc/reading',
        },
      ],
      lan: { enabled: false, address: null },
    };
    stubService(() => state, (body) => {
      calls.push(body);
      const asked = body as { readonly expiresInDays?: number | null; readonly password?: string | null };
      state = {
        links: [
          {
            slug: 'reading',
            createdAt: '2026-09-15T10:00:00.000Z',
            expiresAt:
              asked.expiresInDays === undefined || asked.expiresInDays === null
                ? null
                : new Date(Date.now() + asked.expiresInDays * 24 * 60 * 60 * 1000).toISOString(),
            locked: asked.password === undefined ? false : asked.password !== null,
            url: 'http://127.0.0.1:5174/share/abc/reading',
          },
        ],
        lan: { enabled: false, address: null },
      };
    });

    const user = userEvent.setup();
    openDialog();

    // A deadline is a promise attached to the address, so it is set without
    // changing it (`AC4`, `AC7`).
    await user.click(await screen.findByRole('button', { name: '7 天' }));
    expect(calls).toEqual([{ slug: 'reading', expiresInDays: 7 }]);
    expect(await screen.findByText(/这个地址将在/u)).toBeInTheDocument();

    // And a password turns the address into half of the secret (`AC3`).
    await user.type(screen.getByLabelText(/密码（可留空）/u), 'let me in');
    await user.click(screen.getByRole('button', { name: '设置密码' }));
    expect(calls[1]).toEqual({ slug: 'reading', password: 'let me in' });
    expect(await screen.findByRole('button', { name: '更新密码' })).toBeInTheDocument();
  });

  it('says what the service said when it cannot answer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 409,
        text: async () => JSON.stringify({ error: '这个服务还不知道你的工作区在哪。' }),
      })),
    );

    openDialog();

    expect(await screen.findByText('这个服务还不知道你的工作区在哪。')).toBeInTheDocument();
  });
});
