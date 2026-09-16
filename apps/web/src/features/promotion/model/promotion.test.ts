import { describe, expect, it } from 'vitest';
import { hasTask, promoteToTask, promotionTitle } from './promotion';

describe('promotionTitle', () => {
  it('names a promotion after the first line that has anything on it', () => {
    expect(promotionTitle({ content: '\n\nBuy oat milk\nand bread', selection: null })).toBe(
      'Buy oat milk',
    );
  });

  it('prefers the words the user selected', () => {
    // "Based on this sentence" is a different act from "based on this record",
    // and the user who highlighted a sentence meant that sentence.
    expect(
      promotionTitle({
        content: 'Interval repetition\nworth revisiting',
        selection: 'worth revisiting',
      }),
    ).toBe('worth revisiting');
  });

  it('takes one line only, because everything downstream of it is a line', () => {
    expect(
      promotionTitle({ content: 'Buy oat milk\nand bread', selection: null }),
    ).toBe('Buy oat milk');
    expect(promotionTitle({ content: '   ', selection: null })).toBe('');
  });
});

describe('hasTask', () => {
  it('finds a task by its words, and not the prose that repeats them', () => {
    expect(hasTask('- [ ] Buy oat milk\n- [x] Done already', 'Buy oat milk')).toBe(true);
    expect(hasTask('Buy oat milk', 'Buy oat milk')).toBe(false);
    expect(hasTask('- [ ] Buy something else', 'Buy oat milk')).toBe(false);
  });
});

describe('promoteToTask', () => {
  it('appends the task to the record it came from', () => {
    const promoted = promoteToTask({ content: 'Buy oat milk\nand bread', selection: null });

    /*
     * Appended rather than written elsewhere: the task is part of the block, so
     * it inherits the record's dates and the task list's link back leads to the
     * thought itself (`ADR-0030`).
     */
    expect(promoted.content).toBe('Buy oat milk\nand bread\n- [ ] Buy oat milk');
    expect(promoted.lineIndex).toBe(2);
    expect(promoted.added).toBe(true);
  });

  it('leaves no gap between the record and its task', () => {
    const promoted = promoteToTask({ content: 'Buy oat milk\n\n\n', selection: null });

    expect(promoted.content).toBe('Buy oat milk\n- [ ] Buy oat milk');
    expect(promoted.lineIndex).toBe(1);
  });

  it('promotes the selection instead, when there is one', () => {
    const promoted = promoteToTask({
      content: 'One thought\nAnother thought',
      selection: 'Another thought',
    });

    expect(promoted.content).toBe(
      'One thought\nAnother thought\n- [ ] Another thought',
    );
  });

  it('changes nothing when the work is already written down', () => {
    // Asking twice is one request, not two tasks.
    const content = 'Buy oat milk\n- [ ] Buy oat milk';
    const promoted = promoteToTask({ content, selection: null });

    expect(promoted.added).toBe(false);
    expect(promoted.content).toBe(content);
    expect(promoted.lineIndex).toBe(1);
  });

  it('changes nothing when there is nothing to name the task after', () => {
    const promoted = promoteToTask({ content: '   \n\n', selection: null });

    expect(promoted.added).toBe(false);
    expect(promoted.content).toBe('   \n\n');
  });
});
