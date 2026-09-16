import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryStorage, type StoragePort } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { parseCaptureRequest, type OrgDownShellBridge } from '../model/capture-window';
import CaptureWindow from './CaptureWindow';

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

/** Points the window at an empty workspace, and returns it for assertions. */
const seed = (overrides: Partial<Workspace['settings']> = {}): StoragePort => {
  const storage = createMemoryStorage();
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly', ...overrides },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
  return storage;
};

/** A shell bridge whose answer the test decides. */
const installShell = (
  mode: 'blank' | 'context' = 'context',
  context: { readonly app: string | null; readonly windowTitle: string | null } = {
    app: 'com.apple.Safari',
    windowTitle: '间隔重复 - 维基百科',
  },
  withheld = false,
): OrgDownShellBridge => {
  const bridge: OrgDownShellBridge = {
    readCaptureRequest: vi.fn(async () => ({ mode, context, withheld })),
    completeCapture: vi.fn(),
    dismissCapture: vi.fn(),
    requestCaptureWindow: vi.fn(),
    onCaptureCommand: vi.fn(),
    onCaptureOpen: vi.fn(),
  };
  (globalThis as { orgdownShell?: OrgDownShellBridge }).orgdownShell = bridge;
  return bridge;
};

/** Forgets the shell, so the surface behaves as it does in a browser. */
const removeShell = (): void => {
  delete (globalThis as { orgdownShell?: OrgDownShellBridge }).orgdownShell;
};

/** Reads everything the workspace holds, to see what was written. */
const readAll = async (storage: StoragePort): Promise<string> => {
  const paths = await storage.list();
  const texts = await Promise.all(paths.map((path) => storage.readText(path)));
  return texts.join('\n');
};

const requestFor = (search: string) => {
  const request = parseCaptureRequest(search);
  if (request === null) {
    throw new Error(`Fixture search must be a capture request: ${search}`);
  }
  return request;
};

describe('the capture window', () => {
  it('writes what was in front into the entry, and asks to be hidden', async () => {
    const storage = seed();
    const shell = installShell();
    const user = userEvent.setup();
    render(<CaptureWindow request={requestFor('?capture=context')} />);

    await user.click(await screen.findByLabelText('捕捉内容'));
    await user.paste('读到一个关于间隔重复的观点');
    await user.click(screen.getByRole('button', { name: '记下来' }));

    await waitFor(() => {
      expect(shell.completeCapture).toHaveBeenCalled();
    });

    /*
     * The facts land in the drawer, where a search can use them and a person
     * reading the file in Emacs can see where the thought came from.
     */
    const text = await readAll(storage);
    expect(text).toContain(':CAPTURED_APP: com.apple.Safari');
    expect(text).toContain(':CAPTURED_WINDOW: 间隔重复 - 维基百科');
    expect(text).toContain('读到一个关于间隔重复的观点');
    removeShell();
  });

  it('leaves the facts out when the user drops them', async () => {
    const storage = seed();
    const shell = installShell();
    const user = userEvent.setup();
    render(<CaptureWindow request={requestFor('?capture=context')} />);

    // Shown as one line: the application, then what the window called itself.
    await screen.findByText(/com\.apple\.Safari · 间隔重复 - 维基百科/);
    await user.click(screen.getByRole('button', { name: '不记录来源应用' }));
    await user.click(screen.getByLabelText('捕捉内容'));
    await user.paste('不想记来源');
    await user.click(screen.getByRole('button', { name: '记下来' }));

    // An application that silently records what you were doing is a log, not a
    // second brain (`ADR-0012` §2).
    await waitFor(async () => {
      const text = await readAll(storage);
      expect(text).toContain('不想记来源');
      expect(text).not.toContain('CAPTURED_APP');
    });
    expect(shell.completeCapture).toHaveBeenCalled();
    removeShell();
  });

  it('infers nothing for a blank capture, even when the shell knows more', async () => {
    const storage = seed();
    /*
     * A blank capture is the chord that records nothing, and the window is the
     * last place that can make it true — so the shell is deliberately given
     * facts it should not have sent.
     */
    installShell('blank');
    const user = userEvent.setup();
    render(<CaptureWindow request={requestFor('?capture=blank')} />);

    await user.click(await screen.findByLabelText('捕捉内容'));
    await user.paste('凭空想到的');
    await user.click(screen.getByRole('button', { name: '记下来' }));

    await waitFor(async () => {
      expect(await readAll(storage)).toContain('凭空想到的');
    });
    expect(await readAll(storage)).not.toContain('CAPTURED_APP');
    removeShell();
  });

  it('prefills from the clipboard only when the workspace opted in', async () => {
    seed({ clipboardCapture: true });
    installShell();
    const readText = vi.fn(async () => '刚复制的一句话');
    Object.defineProperty(globalThis.navigator, 'clipboard', {
      value: { readText },
      configurable: true,
    });

    render(<CaptureWindow request={requestFor('?capture=context')} />);

    expect(await screen.findByDisplayValue('刚复制的一句话')).toBeInTheDocument();
    // The box says where the text came from rather than leaving it a surprise.
    expect(screen.getByText('内容来自剪贴板')).toBeInTheDocument();
    removeShell();
  });

  it('reads nothing at all when the shell refused to look', async () => {
    seed({ clipboardCapture: true });
    /*
     * What a password manager in front looks like from here: no context, and a
     * refusal rather than an absence — so the clipboard is not touched either,
     * even though the workspace allows it (`ADR-0012` §5).
     */
    installShell('context', { app: null, windowTitle: null }, true);
    const readText = vi.fn(async () => '刚复制的密码');
    Object.defineProperty(globalThis.navigator, 'clipboard', {
      value: { readText },
      configurable: true,
    });

    render(<CaptureWindow request={requestFor('?capture=context')} />);

    await screen.findByLabelText('捕捉内容');
    expect(readText).not.toHaveBeenCalled();
    expect(screen.queryByText('内容来自剪贴板')).not.toBeInTheDocument();
    removeShell();
  });

  it('stays open in a browser, and says what happened', async () => {
    const storage = seed();
    removeShell();
    const user = userEvent.setup();
    render(<CaptureWindow request={requestFor('?capture=context&app=firefox&window=一篇论文')} />);

    await user.click(await screen.findByLabelText('捕捉内容'));
    await user.paste('没有壳层也要能记');
    await user.click(screen.getByRole('button', { name: '记下来' }));

    // Nothing can hide the window, so the box reports and stays ready.
    expect(await screen.findByRole('status')).toHaveTextContent('已记进 Inbox');
    expect(await readAll(storage)).toContain(':CAPTURED_APP: firefox');
  });

  it('goes away on Escape without writing anything', async () => {
    const storage = seed();
    const shell = installShell();
    const user = userEvent.setup();
    render(<CaptureWindow request={requestFor('?capture=context')} />);

    await user.click(await screen.findByLabelText('捕捉内容'));
    await user.paste('算了，不记了');
    await user.keyboard('{Escape}');

    expect(shell.dismissCapture).toHaveBeenCalled();
    // Nothing the user typed reached the workspace.
    expect(await readAll(storage)).not.toContain('算了，不记了');
    removeShell();
  });
});
