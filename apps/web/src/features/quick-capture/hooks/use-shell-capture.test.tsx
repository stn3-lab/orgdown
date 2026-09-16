import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { act } from 'react';
import { CommandProvider, useCommand } from '@/features/commands';
import type { CaptureWindowMode, OrgDownShellBridge } from '../model/capture-window';
import { useShellCapture } from './use-shell-capture';

/** The listener the shell would call when a chord arrives. */
let listener: ((mode: CaptureWindowMode) => void) | null = null;

/** How many capture commands actually ran. */
let captured = 0;

/** A bridge that records what the page asked it to do. */
const installShell = (): { readonly requestCaptureWindow: ReturnType<typeof vi.fn> } => {
  const requestCaptureWindow = vi.fn();
  const bridge: OrgDownShellBridge = {
    readCaptureRequest: vi.fn(async () => ({
      mode: 'blank' as const,
      context: { app: null, windowTitle: null },
      withheld: false,
    })),
    completeCapture: vi.fn(),
    dismissCapture: vi.fn(),
    requestCaptureWindow,
    onCaptureOpen: vi.fn(),
    onCaptureCommand: vi.fn((next) => {
      listener = next;
    }),
  };
  (globalThis as { orgdownShell?: OrgDownShellBridge }).orgdownShell = bridge;
  return { requestCaptureWindow };
};

/** A page that listens to the shell and registers capture commands. */
const Page = ({ registerSelection }: { readonly registerSelection: boolean }) => {
  useShellCapture();
  useCommand({
    id: 'journal.capture',
    title: '空白捕捉',
    run: () => {
      captured += 1;
    },
  });
  useCommand({
    id: registerSelection ? 'journal.captureSelection' : 'journal.somethingElse',
    title: '上下文捕捉',
    run: () => {
      captured += 1;
    },
  });
  return null;
};

/** Fires a chord the way the shell does. */
const fire = async (mode: CaptureWindowMode): Promise<void> => {
  await act(async () => {
    listener?.(mode);
  });
};

afterEach(() => {
  delete (globalThis as { orgdownShell?: OrgDownShellBridge }).orgdownShell;
  listener = null;
  captured = 0;
});

describe('useShellCapture', () => {
  it('runs the application command for the chord the shell received', async () => {
    installShell();
    render(
      <CommandProvider>
        <Page registerSelection />
      </CommandProvider>,
    );

    await fire('blank');

    // The shell saw the key; the application is what knows what capture means.
    await waitFor(() => {
      expect(captured).toBe(1);
    });
  });

  it('asks for the window when the page has no such command', async () => {
    const shell = installShell();
    render(
      <CommandProvider>
        <Page registerSelection={false} />
      </CommandProvider>,
    );

    // A reader on another page has nothing to capture from, and a chord that
    // silently does nothing is worse than one that opens a box.
    await fire('context');

    await waitFor(() => {
      expect(shell.requestCaptureWindow).toHaveBeenCalledWith('context');
    });
    expect(captured).toBe(0);
  });

  it('does nothing at all outside the shell', async () => {
    render(
      <CommandProvider>
        <Page registerSelection />
      </CommandProvider>,
    );

    await fire('blank');

    expect(listener).toBeNull();
    expect(captured).toBe(0);
  });
});
