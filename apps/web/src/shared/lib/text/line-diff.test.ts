import { describe, expect, it } from 'vitest';
import { composeSegments, diffSegments } from './line-diff';

/** Every change id in a diff, for accepting all of them. */
const allChanges = (segments: ReturnType<typeof diffSegments>): ReadonlySet<string> =>
  new Set(
    segments.flatMap((segment) => (segment.kind === 'change' ? [segment.id] : [])),
  );

describe('diffSegments', () => {
  it('reports nothing changed when nothing changed', () => {
    const segments = diffSegments('一\n二\n', '一\n二\n');

    expect(segments).toEqual([{ kind: 'same', lines: ['一', '二', ''] }]);
  });

  it('separates what changed from what did not', () => {
    const segments = diffSegments('一\n二\n三', '一\n二改\n三');

    expect(segments).toEqual([
      { kind: 'same', lines: ['一'] },
      { kind: 'change', id: 'change-1', before: ['二'], after: ['二改'] },
      { kind: 'same', lines: ['三'] },
    ]);
  });

  it('reports a pure insertion as a change with nothing before it', () => {
    const segments = diffSegments('一\n二', '一\n新的\n二');

    expect(segments).toEqual([
      { kind: 'same', lines: ['一'] },
      { kind: 'change', id: 'change-1', before: [], after: ['新的'] },
      { kind: 'same', lines: ['二'] },
    ]);
  });

  it('reports a pure deletion as a change with nothing after it', () => {
    const segments = diffSegments('一\n二\n三', '一\n三');

    expect(segments).toEqual([
      { kind: 'same', lines: ['一'] },
      { kind: 'change', id: 'change-1', before: ['二'], after: [] },
      { kind: 'same', lines: ['三'] },
    ]);
  });

  it('keeps the changes apart when they are far from each other', () => {
    const segments = diffSegments('一\n二\n三\n四\n五', '一改\n二\n三\n四\n五改');
    const changes = segments.filter((segment) => segment.kind === 'change');

    // Two edits are two things to agree to, not one.
    expect(changes.map((change) => change.id)).toEqual(['change-1', 'change-2']);
  });

  it('treats a line-for-line replacement as one change per line', () => {
    /*
     * Two edits that happen to sit next to each other are still two things the
     * user asked about separately: merging them would mean accepting both or
     * neither, which is what Agent mode exists to avoid.
     */
    const segments = diffSegments('*** 标题\n- 列出的事项', '** 标题\n- 逐项列出的事项');
    const changes = segments.filter((segment) => segment.kind === 'change');

    expect(changes).toEqual([
      { kind: 'change', id: 'change-1', before: ['*** 标题'], after: ['** 标题'] },
      { kind: 'change', id: 'change-2', before: ['- 列出的事项'], after: ['- 逐项列出的事项'] },
    ]);
  });

  it('keeps a stretch of different lengths as one change', () => {
    // A deletion next to an insertion cannot be paired up honestly, so the
    // stretch is one thing to read.
    const segments = diffSegments('一\n二\n三', '一\n新的');
    const changes = segments.filter((segment) => segment.kind === 'change');

    expect(changes).toEqual([
      { kind: 'change', id: 'change-1', before: ['二', '三'], after: ['新的'] },
    ]);
    expect(composeSegments(segments, new Set())).toBe('一\n二\n三');
    expect(composeSegments(segments, allChanges(segments))).toBe('一\n新的');
  });

  it('gives the original back when nothing is accepted', () => {
    /*
     * The property the whole feature rests on: a user who accepts nothing has
     * the document they started with, byte for byte.
     */
    const before = '* 标题\n\n一段话\n- [ ] 一件事\n另一段';
    const after = '** 标题\n\n一段话\n- [x] 一件事\n另一段';
    const segments = diffSegments(before, after);

    expect(composeSegments(segments, new Set())).toBe(before);
  });

  it('gives the proposal back when everything is accepted', () => {
    const before = '* 标题\n\n一段话\n';
    const after = '* 标题\n\n** 一段话\n- [ ] 新的一件\n';
    const segments = diffSegments(before, after);

    expect(composeSegments(segments, allChanges(segments))).toBe(after);
  });

  it('keeps the parts that were not accepted', () => {
    const before = '一\n二\n三\n四\n五';
    const after = '一改\n二\n三\n四\n五改';
    const segments = diffSegments(before, after);
    const first = segments.find((segment) => segment.kind === 'change');

    // Only the first edit is taken; the last line stays as the user wrote it.
    expect(composeSegments(segments, new Set([first?.kind === 'change' ? first.id : '']))).toBe(
      '一改\n二\n三\n四\n五',
    );
  });

  it('handles the ends of a document', () => {
    // An empty document, and an insertion at the very end.
    expect(composeSegments(diffSegments('', '一'), new Set())).toBe('');
    expect(
      composeSegments(diffSegments('一', '一\n二'), allChanges(diffSegments('一', '一\n二'))),
    ).toBe('一\n二');
  });

  it('falls back to one change when the document is too long to compare', () => {
    const line = 'x'.repeat(10);
    const before = Array.from({ length: 2100 }, () => line).join('\n');
    const after = `${before}\nnew`;
    const segments = diffSegments(before, after);

    // Honest rather than clever: the whole document is one thing to read.
    expect(segments).toHaveLength(1);
    expect(segments[0]?.kind).toBe('change');
    expect(composeSegments(segments, new Set())).toBe(before);
  });
});
