import { describe, expect, it } from 'vitest';
import {
  candidateOf,
  gatherCandidates,
  insertReference,
  insertReferences,
  referenceLineFor,
} from './cluster-gather';
import { documentSections } from './cluster-sections';

describe('referenceLineFor', () => {
  it('writes an ordinary labelled reference, as Org', () => {
    /*
     * The line a gathered material adds is the same shape every other link in
     * this application has (`F-OE-009`), so the deliverable stays ordinary Org
     * that Emacs can read.
     */
    expect(
      referenceLineFor({ key: 'note:资料', kind: 'note', id: '资料', title: '资料', day: '' }),
    ).toBe('- [[orgdown://note/资料][资料]]');
    expect(
      referenceLineFor({
        key: 'journal:entry-1',
        kind: 'journal',
        id: 'entry-1',
        title: '记一句',
        day: '2026-09-07',
      }),
    ).toBe('- [[orgdown://journal/entry-1][记一句]]');
  });

  it('falls back to the id when there is nothing to read', () => {
    // An entry whose first line is blank still needs a label a reader can click.
    expect(
      referenceLineFor({ key: 'note:x', kind: 'note', id: 'x', title: '   ', day: '' }),
    ).toBe('- [[orgdown://note/x][x]]');
  });
});

describe('insertReference', () => {
  it('keeps a blank line between the writing and the new reference', () => {
    // A reference stuck onto the end of a paragraph would change what that
    // paragraph says; this adds, and never edits (`ADR-0002`).
    expect(insertReference('一段话。', '- [[orgdown://note/x][x]]', null)).toBe(
      '一段话。\n\n- [[orgdown://note/x][x]]\n',
    );
    expect(insertReference('一段话。\n\n', '- [[orgdown://note/x][x]]', null)).toBe(
      '一段话。\n\n- [[orgdown://note/x][x]]\n',
    );
  });

  it('starts a body that is empty', () => {
    expect(insertReference('', '- [[orgdown://note/x][x]]', null)).toBe(
      '- [[orgdown://note/x][x]]\n',
    );
    expect(insertReference('', '- [[orgdown://note/x][x]]', 4)).toBe(
      '- [[orgdown://note/x][x]]\n',
    );
  });

  it('takes a whole group of references in one write', () => {
    /*
     * What an expanded node offers (`ADR-0133`): taking five of a document's
     * neighbours is one action, so it is one `Cmd+Z` — the same promise a batch
     * import makes (`ADR-0016`).
     */
    const body = ['* 参考资料', '- [[orgdown://note/甲][甲]]', '', '* 结论'].join('\n');
    const next = insertReferences(
      body,
      ['- [[orgdown://note/乙][乙]]', '- [[orgdown://note/丙][丙]]'],
      0,
    );

    expect(next).toBe(
      ['- [[orgdown://note/乙][乙]]', '- [[orgdown://note/丙][丙]]', '', ...body.split('\n')].join(
        '\n',
      ) + '\n',
    );
    // Nothing to add is not a write.
    expect(insertReferences(body, [], null)).toBe(body);
  });

  it('lands inside a section without touching the heading below it', () => {
    /*
     * The whole point of choosing a section (`ADR-0131`): the reference goes
     * after what that section already says and before the next heading, with
     * exactly one blank line of separation — the same rule an append follows,
     * one line up in the document.
     */
    const body = ['* 结论', '  一句结论。', '', '* 相关工作', '  别人的做法。', ''].join('\n');
    const [, related] = documentSections(body);

    expect(related?.title).toBe('相关工作');
    expect(insertReference(body, '- [[orgdown://note/x][x]]', related?.insertAt ?? null)).toBe(
      [
        '* 结论',
        '  一句结论。',
        '',
        '* 相关工作',
        '  别人的做法。',
        '',
        '- [[orgdown://note/x][x]]',
        '',
      ].join('\n'),
    );
  });

  it('lands at the end of a section that has subsections', () => {
    // Everything under a heading belongs to it, so a material gathered into a
    // section that is really a group of subsections goes after all of them.
    const body = [
      '* 相关工作',
      '  一句话。',
      '** 甲',
      '  甲的正文。',
      '** 乙',
      '  乙的正文。',
      '',
      '* 结论',
    ].join('\n');
    const [related] = documentSections(body);

    expect(insertReference(body, '- [[orgdown://note/x][x]]', related?.insertAt ?? null)).toBe(
      [
        '* 相关工作',
        '  一句话。',
        '** 甲',
        '  甲的正文。',
        '** 乙',
        '  乙的正文。',
        '',
        '- [[orgdown://note/x][x]]',
        '',
        '* 结论',
        '',
      ].join('\n'),
    );
  });

});

describe('gatherCandidates', () => {
  it('offers what the name found and the canvas does not already hold', () => {
    const found = [
      { key: 'note:甲', kind: 'note' as const, id: '甲', title: '甲', day: '' },
      { key: 'note:乙', kind: 'note' as const, id: '乙', title: '乙', day: '' },
    ];

    // The canvas is curated: a candidate the deliverable already cites would be
    // offering the user what they have.
    expect(gatherCandidates(found, new Set(['note:甲'])).map((one) => one.id)).toEqual(['乙']);
  });
});

describe('candidateOf', () => {
  it('is one shape for a document, however it was found', () => {
    // The name query and a card's expanded references report the same facts
    // (`ADR-0133`), so the chip, the reference line and the card cannot drift.
    expect(candidateOf({ kind: 'note', id: '资料', label: '资料', day: '' })).toEqual({
      key: 'note:资料',
      kind: 'note',
      id: '资料',
      title: '资料',
      day: '',
    });
    expect(candidateOf({ kind: 'journal', id: 'e1', label: '那条记录', day: '2026-09-07' })).toEqual({
      key: 'journal:e1',
      kind: 'journal',
      id: 'e1',
      title: '那条记录',
      day: '2026-09-07',
    });
  });
});
