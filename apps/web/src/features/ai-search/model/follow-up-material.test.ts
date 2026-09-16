import { describe, expect, it } from 'vitest';
import type { WorkspaceAnswerSource } from '@/ai/prompts/workspace-answer-prompt';
import { followUpMaterial, sourceIdentity, sourcesNewToTurn } from './follow-up-material';

/** One document, named so the assertions read. */
const source = (reference: string, label = reference): WorkspaceAnswerSource => ({
  reference,
  label,
  day: '',
  text: `${label} 的正文`,
});

describe('the material a follow-up is answered from', () => {
  it('puts what the follow-up found first, then what the conversation had', () => {
    // The question being answered now is the follow-up's, so the documents that
    // answer it have to be inside the prompt's budget (`ADR-0177`).
    const merged = followUpMaterial(
      [source('orgdown://note/装修清单'), source('orgdown://note/预算')],
      [source('orgdown://note/间隔重复'), source('orgdown://note/读书')],
    );

    expect(merged.map(sourceIdentity)).toEqual([
      'orgdown://note/装修清单',
      'orgdown://note/预算',
      'orgdown://note/间隔重复',
      'orgdown://note/读书',
    ]);
  });

  it('keeps one row per document, even when both halves named it', () => {
    const merged = followUpMaterial(
      [source('orgdown://note/装修清单')],
      [source('orgdown://note/装修清单'), source('orgdown://note/间隔重复')],
    );

    expect(merged.map(sourceIdentity)).toEqual([
      'orgdown://note/装修清单',
      'orgdown://note/间隔重复',
    ]);
  });

  it('stops at the number the prompt can number', () => {
    /*
     * Twelve listed rows and eight numbered ones would make every citation past
     * the eighth point at nothing — and a follow-up may not spend more than half
     * of those eight on new material (`ADR-0177`), because that material is the
     * conversation it is part of.
     */
    const many = Array.from({ length: 12 }, (_, index) => source(`orgdown://note/n${index}`));

    expect(followUpMaterial(many, [source('orgdown://note/old')])).toHaveLength(5);
  });

  it('does not let a search rewrite a conversation that is already full', () => {
    /*
     * The case this rule exists for: 「那第二点呢」 reduces to 「第二」「二点」, so
     * the search runs — and an unbounded one would let a document that merely
     * shares a word push out the material the answer was about.
     */
    const previous = Array.from({ length: 8 }, (_, index) => source(`orgdown://note/old${index}`));
    const found = Array.from({ length: 6 }, (_, index) => source(`orgdown://note/noise${index}`));

    const merged = followUpMaterial(found, previous);

    // What it found leads…
    expect(merged.slice(0, 4).map(sourceIdentity)).toEqual(
      found.slice(0, 4).map(sourceIdentity),
    );
    expect(merged).toHaveLength(8);
    // …and the conversation is still recognisable in its own turn: at least half
    // of what it was about survives. (Without the cap only two rows would.)
    expect(merged.filter((entry) => sourceIdentity(entry).includes('old'))).toHaveLength(4);
  });

  it('says which documents the turn had not seen before', () => {
    const previous = [source('orgdown://note/间隔重复')];
    const sources = [source('orgdown://note/装修清单'), source('orgdown://note/间隔重复')];

    expect(sourcesNewToTurn(previous, sources).map(sourceIdentity)).toEqual([
      'orgdown://note/装修清单',
    ]);
    // The first turn of a conversation is not "new" against nothing it had.
    expect(sourcesNewToTurn([], sources)).toHaveLength(2);
  });

  it('recognises a document with no reference by its day and label', () => {
    const attached: WorkspaceAnswerSource = {
      label: '一条记录',
      day: '2026-09-14',
      text: '正文',
    };

    expect(sourceIdentity(attached)).toBe('2026-09-14\u0000一条记录');
    expect(followUpMaterial([attached], [attached])).toHaveLength(1);
  });
});
