import { describe, expect, it } from 'vitest';
import {
  applyLinkTarget,
  detectLinkFragment,
  filterLinkTargets,
  type LinkTarget,
} from './link-completion';

const target = (slug: string, title: string): LinkTarget => ({ slug, title });

const TARGETS: readonly LinkTarget[] = [
  target('interval-repetition', '间隔重复'),
  target('reading-notes', 'Reading notes'),
  target('reading-list', 'Reading list'),
];

describe('detectLinkFragment', () => {
  it('finds an open link under the caret', () => {
    //                      0123456789
    const fragment = detectLinkFragment('see [[Read', 10);

    expect(fragment).toEqual({ query: 'Read', start: 4, end: 10 });
  });

  it('offers the list as soon as both brackets are typed', () => {
    expect(detectLinkFragment('[[', 2)).toEqual({ query: '', start: 0, end: 2 });
  });

  it('stops being a fragment once the brackets close', () => {
    // A finished link is not edited in place: it is deleted and written again.
    expect(detectLinkFragment('[[Read]]', 8)).toBeNull();
    expect(detectLinkFragment('[[Reading notes]] and more', 24)).toBeNull();
  });

  it('does not reach across lines', () => {
    expect(detectLinkFragment('[[older thought\nnow something else', 29)).toBeNull();
  });

  it('ignores brackets from earlier in the text', () => {
    const text = `[[orgdown://note/reading][Reading notes]] ${'x'.repeat(80)}`;

    expect(detectLinkFragment(text, text.length)).toBeNull();
  });

  it('says nothing when there is no link at all', () => {
    expect(detectLinkFragment('just a thought', 14)).toBeNull();
    expect(detectLinkFragment('[[', 0)).toBeNull();
  });
});

describe('filterLinkTargets', () => {
  it('offers the first notes before anything is typed', () => {
    expect(filterLinkTargets(TARGETS, '').map((item) => item.target.title)).toEqual([
      '间隔重复',
      'Reading notes',
      'Reading list',
    ]);
  });

  it('prefers the start of a title over the middle of one', () => {
    // Both Reading titles start with "reading"; "list" is what narrows it, and
    // a title match beats a slug match when the words are the same.
    expect(filterLinkTargets(TARGETS, 'list').map((item) => item.target.title)).toEqual(['Reading list']);
    expect(filterLinkTargets(TARGETS, 'read').map((item) => item.target.title)).toEqual([
      'Reading list',
      'Reading notes',
    ]);
  });

  it('matches Chinese titles, which have no words to match on', () => {
    expect(filterLinkTargets(TARGETS, '重复').map((item) => item.target.title)).toEqual(['间隔重复']);
  });

  it('offers a note whose other name is what was typed, and says which name', () => {
    /*
     * `ADR-0196`/`ADR-0197`: the picker is where a link is written, so it has to
     * find a note by any name the note claims — and the match says which name,
     * which is what the row's detail line shows instead of the slug.
     */
    const withAlias = [...TARGETS, { slug: '间隔重复-sr', title: '间隔重复', aliases: ['SR'] }];
    const rows = filterLinkTargets(withAlias, 'SR');

    expect(rows.map((row) => row.target.title)).toEqual(['间隔重复']);
    expect(rows[0]?.match).toEqual({ rank: 1, via: 'alias', name: 'SR' });
  });

  it('offers nothing when nothing matches', () => {
    expect(filterLinkTargets(TARGETS, 'zzz')).toEqual([]);
  });

  it('keeps the list to a handful', () => {
    const many = Array.from({ length: 30 }, (_, index) => target(`note-${index}`, `Note ${index}`));

    expect(filterLinkTargets(many, 'note', 5)).toHaveLength(5);
  });
});

describe('applyLinkTarget', () => {
  it('writes a reference whose label is the title, and moves the caret past it', () => {
    const text = 'see [[隔';
    const fragment = detectLinkFragment(text, text.length);
    if (fragment === null) {
      throw new Error('The fixture must contain a fragment.');
    }

    const result = applyLinkTarget(text, fragment, target('interval-repetition', '间隔重复'));

    expect(result.value).toBe(
      'see [[orgdown://note/interval-repetition][间隔重复]]',
    );
    expect(result.caret).toBe(result.value.length);
  });

  it('keeps whatever followed the fragment', () => {
    const text = 'as in [[read and elsewhere';
    const fragment = detectLinkFragment(text, 12);
    if (fragment === null) {
      throw new Error('The fixture must contain a fragment.');
    }

    const result = applyLinkTarget(text, fragment, target('reading-list', 'Reading list'));

    expect(result.value).toBe('as in [[orgdown://note/reading-list][Reading list]] and elsewhere');
  });
});
