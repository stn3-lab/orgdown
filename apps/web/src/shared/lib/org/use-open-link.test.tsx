import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { NoteNameProvider } from './NoteNameProvider';
import type { LinkAction } from './classify-link';
import type { NoteLookup } from './note-names';
import { useOpenLink } from './use-open-link';

/**
 * Renders the hook and reports where the router ended up.
 * @param props - Receives the opener so the test can call it.
 * @returns The probe element.
 */
const Harness = ({ onReady }: { readonly onReady: (open: (a: LinkAction) => void) => void }) => {
  const open = useOpenLink();
  const location = useLocation();
  onReady(open);
  return <p>{`${location.pathname}${location.search}`}</p>;
};

/** Renders the hook inside a router and hands back its opener. */
const renderOpener = () => {
  const holder: { current: ((action: LinkAction) => void) | null } = { current: null };
  render(
    <MemoryRouter initialEntries={['/notes/reading']}>
      <Harness
        onReady={(open) => {
          holder.current = open;
        }}
      />
    </MemoryRouter>,
  );
  return holder;
};

/** Renders the hook inside a router **and a workspace's name lookup**. */
const renderOpenerIn = (lookup: NoteLookup, entry: string) => {
  const holder: { current: ((action: LinkAction) => void) | null } = { current: null };
  render(
    <NoteNameProvider lookup={lookup}>
      <MemoryRouter initialEntries={[entry]}>
        <Harness
          onReady={(open) => {
            holder.current = open;
          }}
        />
      </MemoryRouter>
    </NoteNameProvider>,
  );
  return holder;
};

/**
 * Calls the opener the way a click would.
 * @param holder - Holder from {@link renderOpener}.
 * @param action - What the link was classified as.
 */
const open = (
  holder: { current: ((action: LinkAction) => void) | null },
  action: LinkAction,
) => {
  act(() => {
    holder.current?.(action);
  });
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useOpenLink', () => {
  it('routes a note reference to the note', async () => {
    const holder = renderOpener();

    open(holder, { kind: 'internal', reference: 'orgdown://note/reading' });

    await waitFor(() => expect(screen.getByText('/notes/reading')).toBeInTheDocument());
  });

  it('asks the journal page to find an entry by id', async () => {
    const holder = renderOpener();

    open(holder, { kind: 'internal', reference: 'orgdown://journal/abc' });

    // The journal page is the only place that can turn an id into a position in
    // the waterfall, so the route carries the question rather than the answer.
    await waitFor(() => expect(screen.getByText('/timeline?entry=abc')).toBeInTheDocument());
  });

  it('sends a web link to a new tab, leaving the workspace where it was', async () => {
    const holder = renderOpener();
    const opened = vi.fn();
    vi.stubGlobal('open', opened);

    open(holder, { kind: 'external', href: 'https://example.com' });

    expect(opened).toHaveBeenCalledWith(
      'https://example.com',
      '_blank',
      'noopener,noreferrer',
    );
    expect(screen.getByText('/notes/reading')).toBeInTheDocument();
  });

  it('ignores a reference it does not understand', async () => {
    const holder = renderOpener();
    const opened = vi.fn();
    vi.stubGlobal('open', opened);

    open(holder, { kind: 'internal', reference: 'orgdown://block/abc' });
    open(holder, null);

    expect(opened).not.toHaveBeenCalled();
    expect(screen.getByText('/notes/reading')).toBeInTheDocument();
  });

  /*
   * A link written as a name (`ADR-0151`, `ADR-0153`): where it lands depends on
   * whether a note answers to it — a note that exists is opened, and a name nobody
   * has written yet travels with the words it was written with, so the page it
   * lands on can offer to create it (`F-OE-009` AC-OE-009.1).
   */
  it('routes a name to the note that answers to it', async () => {
    const holder = renderOpenerIn(
      {
        slugOf: () => 'notes-about-reading',
        has: () => true,
        titleOf: () => 'Reading notes',
        subtitleOf: () => null,
      },
      '/notes/reading',
    );

    open(holder, { kind: 'name', name: 'Reading notes' });

    await waitFor(() =>
      expect(screen.getByText('/notes/notes-about-reading')).toBeInTheDocument(),
    );
  });

  it('carries the written name when no note has it', async () => {
    const holder = renderOpenerIn(
      {
        slugOf: () => 'reading-notes',
        has: () => false,
        titleOf: () => 'Reading notes',
        subtitleOf: () => null,
      },
      '/notes/reading',
    );

    open(holder, { kind: 'name', name: 'Reading notes' });

    await waitFor(() =>
      expect(screen.getByText('/notes/reading-notes?name=Reading%20notes')).toBeInTheDocument(),
    );
  });
});
