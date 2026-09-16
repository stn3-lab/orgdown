import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import AttachmentMedia from './AttachmentMedia';

/**
 * A workspace whose attachments are scripted.
 *
 * Mocked rather than seeded because the component's job is the blob-to-element
 * part: reading, revoking and choosing what to draw. Where the bytes came from
 * is the repository's business, and the repository has its own tests.
 */
const stored = new Map<string, Blob>();

vi.mock('@/app/providers/use-workspace-repositories', () => ({
  useAttachmentRepository: () => ({
    read: async (path: string) => stored.get(path) ?? null,
    save: async () => 'journal/attachments/unused.png',
  }),
}));

const createObjectURL = vi.fn(() => 'blob:orgdown-test');
const revokeObjectURL = vi.fn();

beforeEach(() => {
  stored.clear();
  // jsdom implements neither, and this component exists to use them.
  Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('AttachmentMedia', () => {
  it('shows a screenshot as an image, loaded from the workspace', async () => {
    stored.set('journal/attachments/a.png', new Blob(['bytes'], { type: 'image/png' }));

    render(<AttachmentMedia path="journal/attachments/a.png" />);

    const image = await screen.findByRole('img', { name: 'a.png' });
    expect(image).toHaveAttribute('src', 'blob:orgdown-test');
  });

  it('gives a recording a player instead of a picture', async () => {
    stored.set('journal/attachments/voice.m4a', new Blob(['bytes'], { type: 'audio/mp4' }));

    render(<AttachmentMedia path="journal/attachments/voice.m4a" />);

    expect(await screen.findByLabelText('voice.m4a')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('opens a paper in the browser’s own viewer, where it was quoted', async () => {
    /*
     * `F-OE-006` US1 (`ADR-0088`): a PDF is the one attachment a note *reads*,
     * and the viewer is the browser's — scrolling, zoom and text selection come
     * with it, and nothing is fetched, because the file is in the workspace.
     */
    stored.set('journal/attachments/handout.pdf', new Blob(['pages'], { type: 'application/pdf' }));

    render(<AttachmentMedia path="journal/attachments/handout.pdf" />);

    const viewer = await screen.findByTitle('handout.pdf');
    expect(viewer.tagName).toBe('IFRAME');
    expect(viewer).toHaveAttribute('src', 'blob:orgdown-test');
    // The name stays under it: the viewer does not say which file this is.
    expect(screen.getByText('handout.pdf')).toBeInTheDocument();
  });

  it('leaves a file nobody can draw as nothing to show', async () => {
    // A `.docx` is stored like any attachment; it is the link's label that
    // stands for it, not a viewer.
    stored.set('journal/attachments/notes.docx', new Blob(['bytes'], { type: 'application/msword' }));

    const { container } = render(<AttachmentMedia path="journal/attachments/notes.docx" />);

    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('offers the transcript as captions, so the recording is not mute to a deaf reader', async () => {
    stored.set('journal/attachments/voice.m4a', new Blob(['bytes'], { type: 'audio/mp4' }));

    const { container } = render(
      <AttachmentMedia path="journal/attachments/voice.m4a" captions="今天和团队讨论了排期。" />,
    );
    await screen.findByLabelText('voice.m4a');

    const track = container.querySelector('track');
    expect(track).toHaveAttribute('kind', 'captions');
    expect(track).toHaveAttribute('src', 'blob:orgdown-test');
    expect(track).toHaveAttribute('default');
  });

  it('adds no caption track to a recording that was never transcribed', async () => {
    stored.set('journal/attachments/voice.m4a', new Blob(['bytes'], { type: 'audio/mp4' }));

    const { container } = render(<AttachmentMedia path="journal/attachments/voice.m4a" />);
    await screen.findByLabelText('voice.m4a');

    expect(container.querySelector('track')).toBeNull();
  });

  it('says a file is gone rather than drawing a broken element', async () => {
    render(<AttachmentMedia path="journal/attachments/missing.png" />);

    expect(await screen.findByText(/附件不在了：missing\.png/)).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('releases the blob when the card goes away', async () => {
    stored.set('journal/attachments/a.png', new Blob(['bytes'], { type: 'image/png' }));
    const { unmount } = render(<AttachmentMedia path="journal/attachments/a.png" />);
    await screen.findByRole('img', { name: 'a.png' });

    unmount();

    // An object URL pins its blob in memory until it is released.
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:orgdown-test'));
  });
});
