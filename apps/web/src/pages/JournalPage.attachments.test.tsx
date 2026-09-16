import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { WorkspaceProvider } from '@/app/providers/workspace-provider';
import { useWorkspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import { SettingsDialogProvider } from '@/features/journal-settings/store/SettingsDialogProvider';
import type { StoragePort } from '@/shared/lib/storage';
import JournalPage from './JournalPage';

/** The carrier the page writes to, captured so the files it makes are visible. */
const carrier: { storage: StoragePort | null } = { storage: null };

const CarrierProbe = () => {
  carrier.storage = useWorkspace().storage;
  return null;
};

const renderPage = () =>
  render(
    <WorkspaceProvider>
      <CommandProvider>
        <SettingsDialogProvider>
          <MemoryRouter>
            <CarrierProbe />
            <JournalPage />
          </MemoryRouter>
        </SettingsDialogProvider>
      </CommandProvider>
    </WorkspaceProvider>,
  );

beforeEach(() => {
  Object.defineProperty(URL, 'createObjectURL', {
    value: vi.fn(() => 'blob:orgdown-page-test'),
    configurable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('JournalPage attachments', () => {
  /**
   * A `FileList`, as a drop provides it.
   *
   * jsdom has no `DataTransfer`, so the payload is faked — but faked to the
   * same shape the browser uses (`length` plus `item`), not to whatever is
   * convenient for the caller.
   */
  const droppedFiles = (...files: readonly File[]) => ({
    files: { length: files.length, item: (index: number) => files[index] ?? null },
    types: ['Files'],
  });

  it('keeps a pasted screenshot in the workspace and shows it in the entry', async () => {
    const user = userEvent.setup();
    renderPage();

    const composer = (await screen.findByLabelText('写点什么')) as HTMLTextAreaElement;
    const screenshot = new File([new Uint8Array([137, 80, 78, 71])], 'shot.png', {
      type: 'image/png',
    });

    fireEvent.paste(composer, { clipboardData: { files: [screenshot] } });
    await waitFor(() => expect(composer.value).toMatch(/\[\[file:/));

    await user.click(composer);
    await user.keyboard('上面那张图{Enter}');

    // The bytes are in the workspace next to the journal, not inlined in the
    // text, and the link in the entry points at them.
    const storage = carrier.storage;
    expect(storage).not.toBeNull();
    const attachment = (await storage?.list('journal/attachments')) ?? [];
    expect(attachment).toHaveLength(1);
    expect(attachment[0]).toMatch(/^journal\/attachments\/.+\.png$/);
    await expect(storage?.readBytes(attachment[0] as string)).resolves.not.toBeNull();

    const bucket = (await storage?.list('journal')) ?? [];
    await expect(storage?.readText(bucket[0] as string)).resolves.toContain(attachment[0]);

    // And the card draws it rather than spelling the link out.
    expect(await screen.findByRole('img', { name: /\.png$/ })).toHaveAttribute(
      'src',
      'blob:orgdown-page-test',
    );
  });

  it('says which file a drop did not take, while the others land', async () => {
    renderPage();
    await screen.findByLabelText('写点什么');

    /*
     * A drop is three files and one of them is a video past the limit
     * (`ADR-0145`). Before this, the two that landed were stored and the third
     * vanished without a word — the one failure a user cannot tell from a
     * gesture that never registered.
     */
    const screenshot = new File([new Uint8Array([137, 80, 78, 71])], 'shot.png', {
      type: 'image/png',
    });
    const huge = new File([new Uint8Array(1)], 'clip.mov', { type: 'video/quicktime' });
    Object.defineProperty(huge, 'size', { value: 60 * 1024 * 1024 });

    const composer = await screen.findByLabelText('写点什么');
    const page = composer.closest('div[class*="min-h-full"]') as HTMLElement;
    fireEvent.drop(page, { dataTransfer: droppedFiles(screenshot, huge) });

    expect(await screen.findByRole('status')).toHaveTextContent(
      '没有收下「clip.mov」：太大了（60 MB，上限 25 MB）。',
    );
    // The rest of the drop still became an entry: a refusal is not a failure of
    // the gesture, it is a sentence about one file in it.
    await waitFor(async () => {
      const stored = (await carrier.storage?.list('journal/attachments')) ?? [];
      expect(stored).toHaveLength(1);
    });
  });

  it('turns a recording into text the entry can be searched for', async () => {
    const user = userEvent.setup();
    const speech = new File([new Uint8Array([1, 2, 3, 4])], 'voice.webm', { type: 'audio/webm' });
    // The transcriber is the bridge's business; here it answers inline.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ text: '今天和团队讨论了排期。' }),
      })),
    );
    renderPage();

    const composer = (await screen.findByLabelText('写点什么')) as HTMLTextAreaElement;
    fireEvent.paste(composer, { clipboardData: { files: [speech] } });
    await waitFor(() => expect(composer.value).toMatch(/\[\[file:/));

    await user.click(composer);
    await user.keyboard('语音备忘{Enter}');

    await user.click(await screen.findByRole('button', { name: '转文字' }));

    // The transcript is the user's own text once it lands: readable, editable
    // and searchable, which is the point of transcribing at all.
    expect(await screen.findByText(/转写：今天和团队讨论了排期。/)).toBeInTheDocument();
    const storage = carrier.storage;
    const buckets = (await storage?.list('journal')) ?? [];
    await expect(storage?.readText(buckets[0] as string)).resolves.toContain(
      '转写：今天和团队讨论了排期。',
    );
  });

  it('turns dropped files into entries, one per file', async () => {
    renderPage();

    const page = await screen.findByLabelText('写点什么');
    const screenshot = new File([new Uint8Array([1, 2, 3])], 'shot.png', { type: 'image/png' });
    const handout = new File([new Uint8Array([4, 5])], 'handout.pdf', {
      type: 'application/pdf',
    });

    fireEvent.drop(page.closest('div[class*="min-h-full"]') as HTMLElement, {
      dataTransfer: droppedFiles(screenshot, handout),
    });

    // One entry per file: a drop is the capture, and each file is its own thing.
    expect(await screen.findAllByRole('img', { name: /\.png$/ })).toHaveLength(1);
    expect(await screen.findByText(/handout\.pdf/)).toBeInTheDocument();

    const storage = carrier.storage;
    const attachments = (await storage?.list('journal/attachments')) ?? [];
    expect(attachments).toHaveLength(2);
    const buckets = (await storage?.list('journal')) ?? [];
    const text = (await storage?.readText(buckets[0] as string)) ?? '';
    expect(text.match(/\[\[file:journal\/attachments\//g)).toHaveLength(2);
  });
});
