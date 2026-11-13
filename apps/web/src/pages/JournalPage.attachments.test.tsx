import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { WorkspaceProvider } from '@/app/providers/workspace-provider';
import { useWorkspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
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
          <MemoryRouter>
            <CarrierProbe />
            <JournalPage />
          </MemoryRouter>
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

});
