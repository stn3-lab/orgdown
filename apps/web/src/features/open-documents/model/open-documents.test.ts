import { describe, expect, it } from 'vitest';
import {
  closeAllDocuments,
  closeDocument,
  closeOtherDocuments,
  forgetClosed,
  MAX_PINNED_NOTES,
  MAX_OPEN_TABS,
  MAX_RECENTLY_CLOSED,
  moveTab,
  nudgeDrop,
  NO_OPEN_DOCUMENTS,
  openDocument,
  pinNote,
  rememberClosed,
  renamePinned,
  renameTab,
  resumePath,
  stepDocument,
  tabOrder,
  unpinNote,
  type OpenDocuments,
} from './open-documents';

const withTabs = (...tabs: string[]): OpenDocuments => ({ tabs, active: tabs[0] ?? null });

describe('openDocument', () => {
  it('opens a note as a tab in front', () => {
    expect(openDocument(NO_OPEN_DOCUMENTS, '读书')).toEqual({ tabs: ['读书'], active: '读书' });
  });

  it('activates a note that is already open rather than opening it twice', () => {
    // Two tabs onto one file would be two places to write in it.
    expect(openDocument(withTabs('甲', '乙'), '乙')).toEqual({
      tabs: ['甲', '乙'],
      active: '乙',
    });
  });

  it('says nothing for a blank name', () => {
    expect(openDocument(withTabs('甲'), '  ')).toEqual(withTabs('甲'));
  });

  it('keeps the strip at its width instead of refusing the next note', () => {
    const full: OpenDocuments = {
      tabs: Array.from({ length: MAX_OPEN_TABS }, (_, index) => `笔记 ${index}`),
      active: '笔记 0',
    };

    const next = openDocument(full, '最新的');

    expect(next.tabs).toHaveLength(MAX_OPEN_TABS);
    expect(next.tabs.at(-1)).toBe('最新的');
    // The oldest tab is the one least likely to be needed.
    expect(next.tabs).not.toContain('笔记 0');
    expect(next.active).toBe('最新的');
  });
});

describe('closeDocument', () => {
  it('brings the neighbour forward', () => {
    // What every tabbed editor does, and it keeps the reader where they were.
    expect(closeDocument({ tabs: ['甲', '乙', '丙'], active: '乙' }, '乙')).toEqual({
      tabs: ['甲', '丙'],
      active: '丙',
    });
  });

  it('falls back to the last tab when the closed one was at the end', () => {
    expect(closeDocument({ tabs: ['甲', '乙'], active: '乙' }, '乙')).toEqual({
      tabs: ['甲'],
      active: '甲',
    });
  });

  it('leaves the front alone when another tab is closed', () => {
    expect(closeDocument({ tabs: ['甲', '乙'], active: '甲' }, '乙')).toEqual({
      tabs: ['甲'],
      active: '甲',
    });
  });

  it('ends with nothing open, which is a state and not an error', () => {
    expect(closeDocument({ tabs: ['甲'], active: '甲' }, '甲')).toEqual({
      tabs: [],
      active: null,
    });
  });

  it('changes nothing for a note that is not open', () => {
    expect(closeDocument(withTabs('甲'), '乙')).toEqual(withTabs('甲'));
  });
});

describe('pinning a note', () => {
  it('keeps the order the notes were pinned in', () => {
    // A favourite list is a decision the reader made, so it is drawn in the
    // order they made it rather than sorted by anything of ours (`US-OE-005.8`).
    const pinned = pinNote(pinNote([], '丙'), '甲');

    expect(pinned).toEqual(['丙', '甲']);
    // Pinning twice is one pin.
    expect(pinNote(pinned, '甲')).toEqual(['丙', '甲']);
    // And a pin with no name in it is not a pin.
    expect(pinNote(pinned, '  ')).toEqual(['丙', '甲']);
  });

  it('lets a pin fall off the end rather than refusing the note just pinned', () => {
    const full = Array.from({ length: MAX_PINNED_NOTES }, (_, index) => `笔记 ${index}`);

    const next = pinNote(full, '最新的');

    expect(next).toHaveLength(MAX_PINNED_NOTES);
    expect(next.at(-1)).toBe('最新的');
    expect(next).not.toContain('笔记 0');
  });

  it('unpins only a note that is pinned', () => {
    expect(unpinNote(['甲', '乙'], '甲')).toEqual(['乙']);
    // The same list, not a copy of it: an unpin that changes nothing should not
    // look like a change to anything watching.
    const pinned = ['甲'];
    expect(unpinNote(pinned, '乙')).toBe(pinned);
  });

  it('moves a pin with the note that was renamed', () => {
    expect(renamePinned(['甲', '乙'], '甲', '丙')).toEqual(['丙', '乙']);
    expect(renamePinned(['乙'], '甲', '丙')).toEqual(['乙']);
  });
});

describe('tabOrder', () => {
  it('draws the pinned notes first, in pin order, then the rest', () => {
    const documents: OpenDocuments = { tabs: ['甲', '乙', '丙'], active: '甲' };

    expect(tabOrder(documents, ['丙', '甲'])).toEqual([
      { slug: '丙', pinned: true },
      { slug: '甲', pinned: true },
      { slug: '乙', pinned: false },
    ]);
  });

  it('does not draw a pinned note that is not open', () => {
    /*
     * The strip says what is open (`ADR-0089`); the 「固定」 group of the notes
     * list is where the favourites that are closed are listed.
     */
    expect(tabOrder({ tabs: ['甲'], active: '甲' }, ['乙'])).toEqual([
      { slug: '甲', pinned: false },
    ]);
  });
});

describe('the strip at its full width', () => {
  it('evicts an unpinned tab before a pinned one', () => {
    const full: OpenDocuments = {
      tabs: Array.from({ length: MAX_OPEN_TABS }, (_, index) => `笔记 ${index}`),
      active: '笔记 0',
    };

    const next = openDocument(full, '打开的', ['笔记 5']);

    /*
     * A pin is a promise that the note stays where the reader put it, so the
     * oldest tab that is *not* pinned is the one that goes (AC-OE-005.6).
     */
    expect(next.tabs).toContain('笔记 5');
    expect(next.tabs).not.toContain('笔记 0');
    expect(next.tabs).toHaveLength(MAX_OPEN_TABS);
  });

  it('gives up the oldest tab when every tab is pinned', () => {
    const full: OpenDocuments = {
      tabs: Array.from({ length: MAX_OPEN_TABS }, (_, index) => `笔记 ${index}`),
      active: '笔记 0',
    };

    const next = openDocument(full, '打开的', [...full.tabs]);

    // The strip stays a strip: twenty pinned notes and a twenty-first open is a
    // scrollbar, and the oldest is still the one least likely to be needed.
    expect(next.tabs).toHaveLength(MAX_OPEN_TABS);
    expect(next.tabs).not.toContain('笔记 0');
  });
});

describe('what was closed recently', () => {
  it('puts the note that was just closed in front', () => {
    /*
     * `AC-OE-005.5`: the switcher offers what was just shut, which is the note a
     * reader wants back when they closed it by accident.
     */
    expect(rememberClosed(['乙'], '甲')).toEqual(['甲', '乙']);
  });

  it('moves a note that is closed twice rather than listing it twice', () => {
    expect(rememberClosed(['乙', '甲'], '甲')).toEqual(['甲', '乙']);
    expect(rememberClosed([], '  ')).toEqual([]);
  });

  it('keeps a short list', () => {
    const full = Array.from({ length: MAX_RECENTLY_CLOSED }, (_, index) => `甲 ${String(index)}`);

    const next = rememberClosed(full, '刚才那篇');

    expect(next).toHaveLength(MAX_RECENTLY_CLOSED);
    expect(next[0]).toBe('刚才那篇');
    expect(next).not.toContain(`甲 ${String(MAX_RECENTLY_CLOSED - 1)}`);
  });

  it('forgets a note that is gone, and changes nothing otherwise', () => {
    expect(forgetClosed(['甲', '乙'], '甲')).toEqual(['乙']);
    const closed = ['甲'];
    expect(forgetClosed(closed, '乙')).toBe(closed);
  });
});

describe('renameTab', () => {
  it('moves a tab to the note’s new name, in place', () => {
    const documents: OpenDocuments = { tabs: ['甲', '乙', '丙'], active: '乙' };

    // Renaming a document does not move it, and the tab in front is still the
    // one in front — under its new name.
    expect(renameTab(documents, '甲', '丁')).toEqual({
      tabs: ['丁', '乙', '丙'],
      active: '乙',
    });
    expect(renameTab(documents, '乙', '戊').active).toBe('戊');
  });

  it('changes nothing for a note that is not open', () => {
    const documents: OpenDocuments = { tabs: ['甲'], active: '甲' };

    expect(renameTab(documents, '乙', '丙')).toBe(documents);
  });
});

describe('moving a tab', () => {
  const documents: OpenDocuments = { tabs: ['甲', '乙', '丙'], active: '甲' };

  it('puts a tab where it was dropped, and keeps the rest in order', () => {
    // 甲 is taken out and put back beside 丙, on the side the pointer was on.
    expect(moveTab(documents, [], '甲', { slug: '丙', after: false })).toEqual({
      documents: { tabs: ['乙', '甲', '丙'], active: '甲' },
      pinned: [],
    });
    expect(moveTab(documents, [], '甲', { slug: '丙', after: true })).toEqual({
      documents: { tabs: ['乙', '丙', '甲'], active: '甲' },
      pinned: [],
    });
  });

  it('pins a tab dropped among the pinned notes, and unpins one dropped out of them', () => {
    /*
     * The group a tab lands in *is* the answer (`AC-OE-005.1`, and the gesture
     * VS Code writes down for its own two rows): the divider is the line a tab
     * crosses, and crossing it is pinning or unpinning.
     */
    const withPins: OpenDocuments = { tabs: ['甲', '乙', '丙'], active: '甲' };
    const pinned = ['乙'];

    const intoPins = moveTab(withPins, pinned, '丙', { slug: '乙', after: true });
    expect(intoPins.pinned).toEqual(['乙', '丙']);
    // Every tab is still open, in the order the strip draws them: the pinned
    // group is the head of that order, not a separate list of documents.
    expect(intoPins.documents.tabs).toEqual(['乙', '丙', '甲']);

    const outOfPins = moveTab(withPins, pinned, '乙', { slug: '丙', after: true });
    expect(outOfPins.pinned).toEqual([]);
    expect(outOfPins.documents.tabs).toEqual(['甲', '丙', '乙']);
  });

  it('records the order the reader left the strip in', () => {
    // A drag is somebody putting the notes in an order, so both lists are
    // recorded in the order they are drawn rather than in an order of ours.
    const placed = moveTab(
      { tabs: ['甲', '乙', '丙'], active: '甲' },
      ['乙', '丙'],
      '丙',
      { slug: '乙', after: false },
    );

    expect(placed.pinned).toEqual(['丙', '乙']);
  });

  it('drops the oldest pin rather than the ninth one', () => {
    const full = Array.from({ length: MAX_PINNED_NOTES }, (_, index) => `钉 ${String(index)}`);
    const documents: OpenDocuments = { tabs: [...full, '新'], active: '新' };

    const placed = moveTab(documents, full, '新', { slug: '钉 0', after: true });

    expect(placed.pinned).toHaveLength(MAX_PINNED_NOTES);
    expect(placed.pinned).toContain('新');
    expect(placed.pinned).not.toContain('钉 0');
    // The tab still exists — it is the *pin* that fell out, not the note.
    expect(placed.documents.tabs).toContain('钉 0');
  });

  it('changes nothing for a drop that means nothing', () => {
    expect(moveTab(documents, [], '甲', { slug: '甲', after: true })).toEqual({
      documents,
      pinned: [],
    });
    expect(moveTab(documents, [], '甲', { slug: '不在', after: true }).documents).toBe(documents);
    expect(moveTab(documents, [], '不在', { slug: '甲', after: true }).documents).toBe(documents);
  });

  it('nudges the tab in front one place, and stops at the ends', () => {
    /*
     * The keyboard's drag: the same move, asked for the neighbour one place
     * along. A strip is a row rather than a ring — stepping for *reading* wraps,
     * rearranging does not.
     */
    expect(nudgeDrop({ tabs: ['甲', '乙', '丙'], active: '乙' }, [], 1)).toEqual({
      slug: '丙',
      after: true,
    });
    expect(nudgeDrop({ tabs: ['甲', '乙', '丙'], active: '乙' }, [], -1)).toEqual({
      slug: '甲',
      after: false,
    });
    expect(nudgeDrop({ tabs: ['甲', '乙'], active: '乙' }, [], 1)).toBeNull();
    expect(nudgeDrop({ tabs: ['甲', '乙'], active: '甲' }, [], -1)).toBeNull();
    expect(nudgeDrop(NO_OPEN_DOCUMENTS, [], 1)).toBeNull();
    expect(nudgeDrop({ tabs: ['甲', '乙'], active: '甲' }, [], 0)).toBeNull();
  });
});

describe('closing tabs in a bunch', () => {
  const three: OpenDocuments = { tabs: ['甲', '乙', '丙'], active: '乙' };

  it('keeps the tab in front and the pinned notes, and closes the rest', () => {
    // "Close others" means the clutter, not the reader's favourites (`ADR-0109`
    // §2, VS Code's pinned tabs).
    expect(closeOtherDocuments(three, ['丙'])).toEqual({
      tabs: ['乙', '丙'],
      active: '乙',
    });
    // Nothing pinned: everything but the tab being worked on goes.
    expect(closeOtherDocuments(three, [])).toEqual({ tabs: ['乙'], active: '乙' });
  });

  it('leaves a window with nothing in front looking at something', () => {
    // A strip with tabs and nothing in front is not a state a window can be in.
    expect(closeOtherDocuments({ tabs: ['甲', '乙'], active: null }, ['乙'])).toEqual({
      tabs: ['乙'],
      active: '乙',
    });
  });

  it('closes every unpinned tab, and follows a pinned one forward', () => {
    expect(closeAllDocuments(three, ['甲'])).toEqual({ tabs: ['甲'], active: '甲' });
  });

  it('empties a strip with nothing pinned, which is the notes list', () => {
    expect(closeAllDocuments(three, [])).toEqual({ tabs: [], active: null });
  });

  it('changes nothing when there is nothing it may close', () => {
    const pinnedOnly: OpenDocuments = { tabs: ['乙'], active: '乙' };

    expect(closeOtherDocuments(pinnedOnly, ['乙'])).toBe(pinnedOnly);
    expect(closeAllDocuments(pinnedOnly, ['乙'])).toBe(pinnedOnly);
  });
});

describe('stepDocument', () => {
  it('walks the strip, and wraps like a ring', () => {
    expect(stepDocument({ tabs: ['甲', '乙', '丙'], active: '甲' }, 1).active).toBe('乙');
    expect(stepDocument({ tabs: ['甲', '乙', '丙'], active: '丙' }, 1).active).toBe('甲');
    expect(stepDocument({ tabs: ['甲', '乙', '丙'], active: '甲' }, -1).active).toBe('丙');
  });

  it('has nowhere to step with nothing open', () => {
    expect(stepDocument(NO_OPEN_DOCUMENTS, 1)).toEqual(NO_OPEN_DOCUMENTS);
    expect(stepDocument({ tabs: ['甲'], active: '甲' }, 0).active).toBe('甲');
  });
});

describe('resumePath', () => {
  it('hands back the note that was in front when the app starts', () => {
    // `AC-OE-005.4`: reopening the folder resumes what was open.
    expect(resumePath('/', '读书')).toBe('/notes/%E8%AF%BB%E4%B9%A6');
  });

  it('leaves a place somebody chose alone', () => {
    /*
     * Clicking 时间线 in the rail means the timeline, and an address that names
     * a page is that page: only the application's own start address resumes.
     */
    expect(resumePath('/timeline', '读书')).toBeNull();
    expect(resumePath('/notes', '读书')).toBeNull();
    expect(resumePath('/notes/写作', '读书')).toBeNull();
  });

  it('starts where it always has when nothing was open', () => {
    expect(resumePath('/', null)).toBeNull();
  });
});
