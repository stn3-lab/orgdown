import { describe, expect, it } from 'vitest';
import { documentSections } from './cluster-sections';
import { moveReference } from './cluster-filing';

/** A board with three sections, one material filed in each of two of them. */
const body = [
  '#+TITLE: 技术调研',
  '#+OUTPUT: 技术调研报告',
  '',
  '* 参考资料',
  '  甲',
  '  - [[orgdown://note/资料][资料]]',
  '',
  '* 别人的做法',
  '  乙',
  '',
  '* 还没读的',
  '  丙',
  '  - [[orgdown://note/附录][附录]]',
].join('\n');

/** Where a section's content ends, as the page reads it. */
const at = (title: string): number =>
  documentSections(body).find((section) => section.title === title)?.insertAt ?? -1;

/** The lines that say something, to compare documents without their gaps. */
const words = (text: string): readonly string[] =>
  text.split('\n').filter((line) => line.trim() !== '')
    .map((line) => line.trim())
    .sort();

describe('moveReference', () => {
  it('moves a line into another section, and takes it out of the old one', () => {
    /*
     * Filing is a line's position (`ADR-0139`): the same line, byte for byte —
     * including the indentation the user wrote — inserted at the end of the
     * target's subtree, with the blank line it left behind tidied away.
     */
    const moved = moveReference(body, 5, at('还没读的'));

    expect(moved).toBe(
      [
        '#+TITLE: 技术调研',
        '#+OUTPUT: 技术调研报告',
        '',
        '* 参考资料',
        '  甲',
        '',
        '* 别人的做法',
        '  乙',
        '',
        '* 还没读的',
        '  丙',
        '  - [[orgdown://note/附录][附录]]',
        '',
        '  - [[orgdown://note/资料][资料]]',
        '',
      ].join('\n'),
    );
    // Nothing was written and nothing was lost: the same lines, one of them
    // somewhere else.
    expect(words(moved)).toEqual(words(body));
  });

  it('moves a line upwards without walking over the one above it', () => {
    // The target was measured before the cut, so a move upwards has to land
    // where the user pointed rather than one line off.
    const moved = moveReference(body, 12, at('参考资料'));

    expect(moved).toBe(
      [
        '#+TITLE: 技术调研',
        '#+OUTPUT: 技术调研报告',
        '',
        '* 参考资料',
        '  甲',
        '  - [[orgdown://note/资料][资料]]',
        '',
        '  - [[orgdown://note/附录][附录]]',
        '',
        '* 别人的做法',
        '  乙',
        '',
        '* 还没读的',
        '  丙',
      ].join('\n') + '\n',
    );
    expect(words(moved)).toEqual(words(body));
  });

  it('files at the end of the document when there is no section to name', () => {
    const moved = moveReference(body, 5, null);

    expect(moved.split('\n').at(-2)).toBe('  - [[orgdown://note/资料][资料]]');
    expect(moved.endsWith('\n')).toBe(true);
    expect(words(moved)).toEqual(words(body));
  });

  it('does nothing for a line the document does not have', () => {
    // The index remembers a line the note no longer contains (`ADR-0061`), and a
    // move built on one must not write anything.
    expect(moveReference(body, 99, 0)).toBe(body);
    expect(moveReference(body, -1, 0)).toBe(body);
  });

  it('keeps a one-line document a one-line document', () => {
    expect(moveReference('- [[orgdown://note/资料][资料]]', 0, null)).toBe(
      '- [[orgdown://note/资料][资料]]\n',
    );
  });
});
