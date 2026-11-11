import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/*
 * The dataset path is chosen by an environment variable at startup, so this
 * file has to boot the app the way a development server does: set the variable,
 * forget the modules that read it, and import the app afterwards.
 */
const renderSeededApp = async () => {
  vi.stubEnv('VITE_WORKSPACE_SEED', 'demo');
  vi.resetModules();
  const { default: App } = await import('./App');
  render(<App />);
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  // Each test starts at the address it means to test: one of them opens a note.
  window.history.replaceState({}, '', '/');
});

describe('starting with a dataset', () => {
  it('opens a copy of the shipped workspace, and says that it is one', async () => {
    await renderSeededApp();

    /*
     * The words come from the fixture files under `apps/web/fixtures`, which is
     * the point: the dataset is a real workspace, loaded as text.
     */
    expect(await screen.findByText(/复盘（第二周）/)).toBeInTheDocument();
    const banner = document.querySelector('[data-seed-banner]');
    expect(banner).toHaveTextContent('演示 · demo');
    // Notifications are temporarily off (`ADR-0305`), even when the dataset
    // contains a task that would otherwise have raised one.
    expect(screen.queryByRole('complementary', { name: '提醒' })).not.toBeInTheDocument();
    // The short row keeps the full sentence as its accessible name.
    expect(banner).toHaveAttribute('aria-label', expect.stringContaining('改动只写进这份副本'));
  });

  it('puts the dataset back when the user asks for it', async () => {
    await renderSeededApp();
    const user = userEvent.setup();

    /*
     * Waiting for the demo's own words rather than for the composer: the field
     * is on screen (and inert) while the carrier is still being seeded, and a
     * test that types into it first tests nothing.
     */
    await screen.findByText(/复盘（第二周）/);

    // Poking at the demo, the way the mode is meant to be used.
    const composer = screen.getByLabelText('写点什么');
    await user.click(composer);
    await user.type(composer, '临时写的一条{Enter}');
    await waitFor(() => expect(screen.getByText('临时写的一条')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: '重置' }));

    // The starting point is one click away, and the session's edits are gone.
    await waitFor(() => expect(screen.queryByText('临时写的一条')).not.toBeInTheDocument());
    // The rebuilt stream can finish a frame after the draft has left.
    await waitFor(() => expect(screen.getByText(/复盘（第二周）/)).toBeInTheDocument());
  });

  it('jumps to a note by name from the chord, including from inside the editor', async () => {
    /*
     * `F-OE-005` US-OE-005.6: a note is reached by its name, from wherever the
     * reader is. The chord is offered *in* the editor because leaving for
     * another note is something a writer does while writing (`ADR-0083`).
     */
    /*
     * Open a note by address rather than by clicking one in the stream: what is
     * under test is the chord, and the stream's links are their own feature.
     */
    window.history.replaceState({}, '', `/notes/${encodeURIComponent('间隔重复')}`);
    await renderSeededApp();
    const user = userEvent.setup();
    const editor = await screen.findByLabelText('文稿正文');
    await user.click(editor);

    await user.keyboard('{Meta>}p{/Meta}');
    const field = await screen.findByLabelText('跳转到文稿');
    await user.type(field, '周回顾');
    await user.keyboard('{Enter}');

    await waitFor(() =>
      expect(decodeURIComponent(window.location.pathname)).toContain('周回顾'),
    );
    // The editor adopts the note the address now names (`OrgEditor`): the chord
    // leaves the writer in the document they asked for, not in the last one.
    await waitFor(() =>
      expect(screen.getByLabelText('文稿正文')).toHaveTextContent('清空收件箱'),
    );
  });

  it('keeps the notes that were opened, and hands the reader over when one closes', async () => {
    /*
     * `F-OE-005` US-OE-005.1 (`ADR-0089`): a tab is a note, the strip says what
     * is open, and closing the one in front puts the reader in the one beside it.
     */
    await renderSeededApp();
    const user = userEvent.setup();
    await screen.findByText(/复盘（第二周）/);

    // Two notes, opened the way a reader opens them: by name.
    for (const title of ['周回顾', '间隔重复']) {
      await user.keyboard('{Meta>}p{/Meta}');
      await user.type(await screen.findByLabelText('跳转到文稿'), title);
      await user.keyboard('{Enter}');
      await waitFor(() =>
        expect(decodeURIComponent(window.location.pathname)).toContain(title),
      );
    }

    const strip = await screen.findByRole('navigation', { name: '窗口标签' });
    expect(strip.querySelectorAll('[data-document-tab]')).toHaveLength(2);
    // The one in front is the one that was just opened.
    expect(within(strip).getByRole('link', { name: '间隔重复' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await user.click(within(strip).getByRole('button', { name: '关闭标签：间隔重复' }));

    /*
     * One document remains in the window's open-document strip. Closing the
     * other note does not remove the tab that names the current document.
     */
    await waitFor(() =>
      expect(strip.querySelectorAll('[data-document-tab]')).toHaveLength(1),
    );
    expect(decodeURIComponent(window.location.pathname)).toContain('周回顾');
    expect(screen.getByRole('heading', { name: '周回顾' })).toBeInTheDocument();
  });
});
