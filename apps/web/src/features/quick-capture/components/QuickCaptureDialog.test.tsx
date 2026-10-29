import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import QuickCaptureDialog from './QuickCaptureDialog';

/*
 * The box stores what it is given through the workspace, so a test that renders
 * it is a test with a workspace — an empty one in memory (`F-CI-005`).
 */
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

beforeEach(() => {
  workspaceRef.current = {
    storage: createMemoryStorage(),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
});

const documentOrigin = {
  kind: 'document',
  reference: 'orgdown://journal/entry-1',
  label: '9月13日 09:15',
} as const;

describe('QuickCaptureDialog', () => {
  it('opens empty for a capture from nowhere in particular', () => {
    render(
      <QuickCaptureDialog
        open
        isSaving={false}
        seed={{ text: '', origin: null }}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('捕捉内容')).toHaveValue('');
    expect(screen.queryByText('记下它来自')).not.toBeInTheDocument();
  });

  it('opens with the selected text and says where it came from', () => {
    render(
      <QuickCaptureDialog
        open
        isSaving={false}
        seed={{ text: '间隔重复比死记硬背省时间', origin: documentOrigin }}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('捕捉内容')).toHaveValue('间隔重复比死记硬背省时间');
    expect(screen.getByText('记下它来自')).toBeInTheDocument();
    expect(screen.getByText('9月13日 09:15')).toBeInTheDocument();
  });

  it('shows the last lines, so a thought is not written twice', () => {
    render(
      <QuickCaptureDialog
        open
        isSaving={false}
        seed={{ text: '', origin: null }}
        recent={['买燕麦奶', '间隔重复比死记硬背省时间']}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );

    const recent = screen.getByRole('region', { name: '刚刚记下的' });
    expect(within(recent).getByText('买燕麦奶')).toBeInTheDocument();
    expect(within(recent).getByText('间隔重复比死记硬背省时间')).toBeInTheDocument();
  });

  it('keeps the input method\'s Enter to itself', () => {
    const onSubmit = vi.fn();
    render(
      <QuickCaptureDialog
        open
        isSaving={false}
        seed={{ text: '', origin: null }}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    const box = screen.getByLabelText('捕捉内容');
    fireEvent.change(box, { target: { value: 'jiangechongfu' } });
    // The chord the box sends with, on a press the input method owns.
    fireEvent.keyDown(box, { key: 'Enter', keyCode: 229, metaKey: true });

    // Committing the pinyin is not recording it (`ADR-0287`).
    expect(onSubmit).not.toHaveBeenCalled();
    expect(box).toHaveValue('jiangechongfu');

    // The same chord after the commit still records, once.
    fireEvent.keyDown(box, { key: 'Enter', keyCode: 13, metaKey: true });
    expect(onSubmit).toHaveBeenCalledWith('jiangechongfu', null);
  });

  it('records the origin along with the capture', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <QuickCaptureDialog
        open
        isSaving={false}
        seed={{ text: '想法', origin: documentOrigin }}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    await user.click(screen.getByRole('button', { name: '记下来' }));

    expect(onSubmit).toHaveBeenCalledWith('想法', documentOrigin);
  });

  it('lets the user drop the origin, because the thought may not be about it', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <QuickCaptureDialog
        open
        isSaving={false}
        seed={{ text: '想法', origin: documentOrigin }}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    await user.click(screen.getByRole('button', { name: '不关联来源' }));
    await user.click(screen.getByRole('button', { name: '记下来' }));

    expect(onSubmit).toHaveBeenCalledWith('想法', null);
  });

  it('says when the text came from the clipboard, and lets it be cleared', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <QuickCaptureDialog
        open
        isSaving={false}
        seed={{ text: '刚复制的一句话', origin: { kind: 'clipboard' } }}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByLabelText('捕捉内容')).toHaveValue('刚复制的一句话');
    expect(screen.getByText('内容来自剪贴板')).toBeInTheDocument();
    // Nothing is recorded about the clipboard, so there is nothing to unlink.
    expect(screen.queryByRole('button', { name: '不关联来源' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '清空内容' }));

    expect(screen.getByLabelText('捕捉内容')).toHaveValue('');
  });

  it('forgets the previous capture when it is opened again', () => {
    const { rerender } = render(
      <QuickCaptureDialog
        open
        isSaving={false}
        seed={{ text: '第一条', origin: documentOrigin }}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );

    rerender(
      <QuickCaptureDialog
        open
        isSaving={false}
        seed={{ text: '', origin: null }}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('捕捉内容')).toHaveValue('');
    expect(screen.queryByText('记下它来自')).not.toBeInTheDocument();
  });

  it('records a voice note into the box, where a paste would have gone', async () => {
    /*
     * The microphone is a browser API, so the test hands over a stand-in: what
     * matters is that stopping a recording stores it as an attachment and puts
     * the link where the user was writing (`F-CI-005`).
     */
    const stopTrack = vi.fn();
    class FakeRecorder {
      readonly mimeType = 'audio/webm';
      readonly state = 'inactive';
      ondataavailable: ((event: { readonly data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        // The test drives the data and the stop by hand.
      }
      stop() {
        this.ondataavailable?.({ data: new Blob(['voice'], { type: 'audio/webm' }) });
        this.onstop?.();
      }
    }
    Object.defineProperty(globalThis, 'MediaRecorder', {
      value: FakeRecorder,
      configurable: true,
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: stopTrack }] })) },
      configurable: true,
    });

    try {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      render(
        <QuickCaptureDialog
          open
          isSaving={false}
          seed={{ text: '', origin: null }}
          onClose={vi.fn()}
          onSubmit={onSubmit}
        />,
      );

      await user.click(await screen.findByRole('button', { name: '录音' }));
      await user.click(await screen.findByRole('button', { name: '结束录音' }));

      const box = screen.getByLabelText('捕捉内容') as HTMLTextAreaElement;
      await waitFor(() => {
        expect(box.value).toMatch(/\[\[file:journal\/attachments\/.+\.webm\]\]/);
      });
      // The microphone is released as soon as the recording ends.
      expect(stopTrack).toHaveBeenCalled();

      // And the capture that is handed over is the text with the recording in it.
      await user.click(screen.getByRole('button', { name: '记下来' }));
      expect(onSubmit).toHaveBeenCalledWith(box.value, null);
    } finally {
      Reflect.deleteProperty(globalThis, 'MediaRecorder');
      Reflect.deleteProperty(navigator, 'mediaDevices');
    }
  });

  it('says when the microphone would not open, instead of doing nothing', async () => {
    class FakeRecorder {
      readonly mimeType = 'audio/webm';
      readonly state = 'inactive';
      ondataavailable: ((event: { readonly data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        // Never reached: the microphone is refused before a recorder exists.
      }
      stop() {
        this.onstop?.();
      }
    }
    Object.defineProperty(globalThis, 'MediaRecorder', {
      value: FakeRecorder,
      configurable: true,
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn(async () => {
          throw new Error('NotAllowedError');
        }),
      },
      configurable: true,
    });

    try {
      const user = userEvent.setup();
      render(
        <QuickCaptureDialog
          open
          isSaving={false}
          seed={{ text: '', origin: null }}
          onClose={vi.fn()}
          onSubmit={vi.fn()}
        />,
      );

      await user.click(await screen.findByRole('button', { name: '录音' }));

      /* The permission is the user's to refuse; the box says it heard them. */
      expect(await screen.findByText('没能打开麦克风')).toBeInTheDocument();
      // And the control is still there to try again with.
      expect(screen.getByRole('button', { name: '录音' })).toBeInTheDocument();
    } finally {
      Reflect.deleteProperty(globalThis, 'MediaRecorder');
      Reflect.deleteProperty(navigator, 'mediaDevices');
    }
  });
});
