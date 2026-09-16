import { describe, expect, it } from 'vitest';
import { extractTasks, parsePlanningLine, setTaskState, toggleTaskKeyword } from './tasks.ts';

describe('extractTasks', () => {
  it('finds checked and unchecked items with their line numbers', () => {
    const tasks = extractTasks('- [ ] buy milk\nsome prose\n- [X] ship it');

    expect(tasks).toEqual([
      {
        text: 'buy milk',
        done: false,
        partial: false,
        state: 'open',
        keyword: null,
        lineIndex: 0,
        kind: 'checkbox',
        priority: null,
        scheduled: null,
        deadline: null,
        closed: null,
        parked: false,
        parentLineIndex: null,
      },
      {
        text: 'ship it',
        done: true,
        partial: false,
        state: 'done',
        keyword: null,
        lineIndex: 2,
        kind: 'checkbox',
        priority: null,
        scheduled: null,
        deadline: null,
        closed: null,
        parked: false,
        parentLineIndex: null,
      },
    ]);
  });

  it('treats a partial box as an open task', () => {
    const [task] = extractTasks('- [-] in progress');

    expect(task.done).toBe(false);
    expect(task.partial).toBe(true);
    // The board's middle column: Org's own "started" box.
    expect(task.state).toBe('doing');
  });

  it('ignores prose and plain list items', () => {
    expect(extractTasks('no tasks here\n- just a bullet')).toEqual([]);
  });

  it('reads a state the document declared after "in progress" as parked', () => {
    /*
     * The open words are a ladder: `TODO` is to do, `DOING` is in progress, and
     * anything after that is a state the document named for work that is not a
     * next action. The interface keeps those off the day's plate; the file still
     * says exactly what the user wrote (`F-TPM-001`, `parkedKeywords`).
     */
    const content = [
      '#+TODO: TODO DOING WAITING | DONE',
      '* TODO write the report',
      '* DOING read the source',
      '* WAITING reply from Sam',
    ].join('\n');
    const tasks = extractTasks(content);

    expect(tasks.map((task) => [task.keyword, task.state, task.parked])).toEqual([
      ['TODO', 'open', false],
      ['DOING', 'doing', false],
      ['WAITING', 'doing', true],
    ]);
  });

  it('reads the second open word as in progress when that is all the document says', () => {
    // `#+TODO: TODO WAITING | DONE` puts WAITING second, which is the document
    // saying that its in-progress state is called WAITING.
    const content = [
      '#+TODO: TODO WAITING | DONE',
      '* WAITING reply from Sam',
    ].join('\n');

    expect(extractTasks(content).map((task) => task.parked)).toEqual([false]);
  });

  it('never parks a checkbox, which has no keyword to say so', () => {
    const content = [
      '#+TODO: TODO DOING WAITING | DONE',
      '* TODO write the report',
      '  - [ ] collect the numbers',
    ].join('\n');

    expect(extractTasks(content).map((task) => task.parked)).toEqual([false, false]);
  });

  it('reads a schedule and a deadline written on two lines', () => {
    /*
     * Emacs writes them on one line and also on two. Missing the second line
     * would leave the agenda silent about a promise the file states plainly.
     */
    const content = [
      '* TODO write the report',
      '  SCHEDULED: <2026-09-18 Fri>',
      '  DEADLINE: <2026-09-21 Mon>',
    ].join('\n');
    const [task] = extractTasks(content);

    expect(task?.scheduled?.day).toBe('2026-09-18');
    expect(task?.deadline?.day).toBe('2026-09-21');
  });

  it('stops at the first line that is not planning', () => {
    // A `SCHEDULED:` three lines into the body is prose about something else.
    const content = [
      '* TODO write the report',
      '  some prose',
      '  SCHEDULED: <2026-09-18 Fri>',
    ].join('\n');

    expect(extractTasks(content)[0]?.scheduled).toBeNull();
  });

  it('returns nothing for empty content', () => {
    expect(extractTasks('')).toEqual([]);
  });

  it('keeps the line index aligned with the content it came from', () => {
    const content = 'heading\n- [ ] first\n\n- [ ] second';
    const tasks = extractTasks(content);

    // The caller toggles by line, so an off-by-one here would edit the wrong box.
    expect(tasks.map((task) => content.split('\n')[task.lineIndex])).toEqual([
      '- [ ] first',
      '- [ ] second',
    ]);
  });

  describe('steps', () => {
    it('sees an indented checkbox as a step of the one above it', () => {
      const tasks = extractTasks(
        ['- [ ] 写周报', '  - [ ] 收集数字', '  - [x] 起草'].join('\n'),
      );

      expect(tasks.map((task) => task.parentLineIndex)).toEqual([null, 0, 0]);
    });

    it('ends the steps when the next task starts', () => {
      const tasks = extractTasks(
        ['- [ ] 写周报', '  - [ ] 收集数字', '- [ ] 另一件事'].join('\n'),
      );

      expect(tasks.map((task) => task.parentLineIndex)).toEqual([null, 0, null]);
    });

    it('attaches a deeper step to the nearest one above it, not the outermost', () => {
      const tasks = extractTasks(
        ['- [ ] 写周报', '  - [ ] 收集数字', '    - [ ] 从上周的邮件里找'].join('\n'),
      );

      expect(tasks.map((task) => task.parentLineIndex)).toEqual([null, 0, 1]);
    });

    it('does not care about prose between them', () => {
      // The structure is the indentation of the checkboxes, nothing else.
      const tasks = extractTasks(
        ['- [ ] 写周报', '  说明文字', '  - [ ] 收集数字'].join('\n'),
      );

      expect(tasks.map((task) => task.parentLineIndex)).toEqual([null, 0]);
    });

    it('counts a tab as a level', () => {
      const tasks = extractTasks(['- [ ] 写周报', '\t- [ ] 收集数字'].join('\n'));

      expect(tasks[1]?.parentLineIndex).toBe(0);
    });

    it('leaves a checkbox under a heading alone', () => {
      // A heading is not a task, so its checkbox is one.
      const tasks = extractTasks(['* TODO 报告', '  - [ ] 收集数字'].join('\n'));

      expect(tasks.map((task) => task.parentLineIndex)).toEqual([null, null]);
    });
  });

  describe('headlines', () => {
    it('is a task when it carries a keyword', () => {
      const [task] = extractTasks('* TODO [#A] Write the report');

      expect(task).toMatchObject({
        text: 'Write the report',
        done: false,
        kind: 'headline',
        priority: 'A',
        lineIndex: 0,
      });
    });

    it('is finished when the keyword says so', () => {
      const [task] = extractTasks('* DONE Ship it');

      expect(task.done).toBe(true);
      expect(task.text).toBe('Ship it');
    });

    it('is not a task without a keyword', () => {
      // Otherwise every heading in every document would appear on the list.
      expect(extractTasks('* Weekly report\n- [ ] one thing')).toHaveLength(1);
    });

    it('reads the planning line under it', () => {
      const [task] = extractTasks(
        ['* TODO Write the report', '  DEADLINE: <2026-09-20 Sun +1w>'].join('\n'),
      );

      expect(task.deadline).toEqual({ day: '2026-09-20', repeater: '+1w' });
      expect(task.scheduled).toBeNull();
    });

    it('reads both dates when one line carries both', () => {
      const [task] = extractTasks(
        [
          '* TODO Write the report',
          '  SCHEDULED: <2026-09-18 Fri> DEADLINE: <2026-09-20 Sun>',
        ].join('\n'),
      );

      expect(task.scheduled?.day).toBe('2026-09-18');
      expect(task.deadline?.day).toBe('2026-09-20');
    });

    it('lends its priority and dates to the checkboxes under it', () => {
      const tasks = extractTasks(
        [
          '* TODO [#B] Report',
          '  DEADLINE: <2026-09-20 Sun>',
          '  - [ ] collect the numbers',
        ].join('\n'),
      );

      expect(tasks).toHaveLength(2);
      expect(tasks[1]).toMatchObject({
        kind: 'checkbox',
        priority: 'B',
        deadline: { day: '2026-09-20', repeater: null },
      });
    });

    it('stops lending when the block ends', () => {
      const tasks = extractTasks(
        ['* TODO Report', '  DEADLINE: <2026-09-20 Sun>', '* Notes', '- [ ] unrelated'].join('\n'),
      );

      expect(tasks[1]?.deadline).toBeNull();
    });

    it('reads the states the document declared for itself', () => {
      const tasks = extractTasks(
        ['#+TODO: TODO DOING | DONE', '* DOING Write the report', '* DONE Ship it'].join('\n'),
      );

      // `DOING` is a keyword only because this file says it is one, and it is
      // the second open state, which is what "in progress" means.
      expect(tasks.map((task) => [task.keyword, task.state])).toEqual([
        ['DOING', 'doing'],
        ['DONE', 'done'],
      ]);
    });

    it('ignores a keyword the document did not declare', () => {
      // Org reads it as part of the title, and so does everything downstream.
      expect(extractTasks('* DOING Write the report')).toEqual([]);
    });
  });
});

/** A fixed moment, so a `CLOSED:` stamp is a value rather than a race. */
const AT = new Date(2026, 8, 21, 18, 4);

describe('setTaskState', () => {
  it('writes each state into a checkbox as one character', () => {
    const text = '- [ ] 写周报\n下一行';

    expect(setTaskState(text, 0, 'doing')).toBe('- [-] 写周报\n下一行');
    expect(setTaskState(setTaskState(text, 0, 'doing'), 0, 'done')).toBe('- [X] 写周报\n下一行');
    expect(setTaskState(setTaskState(text, 0, 'done'), 0, 'open')).toBe('- [ ] 写周报\n下一行');
  });

  it('leaves the line alone when it is already in that state', () => {
    const text = '- [-] 写周报';

    expect(setTaskState(text, 0, 'doing')).toBe(text);
  });

  it('writes a headline keyword, the moment it was finished, and nothing else', () => {
    /*
     * The heading line comes back byte for byte and the planning line keeps its
     * deadline; the one thing added is Org's own `CLOSED:` (`F-TPM-001` AC4).
     */
    const text = '* TODO [#A] Write the report :work:\n  DEADLINE: <2026-09-20 Sun>';

    expect(setTaskState(text, 0, 'done', undefined, AT)).toBe(
      '* DONE [#A] Write the report :work:\n  DEADLINE: <2026-09-20 Sun> CLOSED: [2026-09-21 Mon 18:04]',
    );
  });

  it('takes the stamp away when the task is opened again', () => {
    const done = '* DONE Write the report\n  SCHEDULED: <2026-09-18 Fri> CLOSED: [2026-09-21 Mon 18:04]';

    expect(setTaskState(done, 0, 'open', undefined, AT)).toBe(
      '* TODO Write the report\n  SCHEDULED: <2026-09-18 Fri>',
    );
  });

  it('writes a planning line for the stamp when the task had none', () => {
    expect(setTaskState('* TODO Write it', 0, 'done', undefined, AT)).toBe(
      '* DONE Write it\n  CLOSED: [2026-09-21 Mon 18:04]',
    );
  });

  it('stamps nothing when the task is already in that state', () => {
    // Asking for what is already true is not a change, and a second `CLOSED:`
    // time would be this product inventing a fact.
    const text = '* DONE Write it\n  CLOSED: [2026-09-01 Tue 09:00]';

    expect(setTaskState(text, 0, 'done', undefined, AT)).toBe(text);
  });

  it('never stamps a checkbox', () => {
    // A checkbox is a step in somebody's text, not a headline Emacs would stamp.
    expect(setTaskState('- [ ] 写周报', 0, 'done', undefined, AT)).toBe('- [X] 写周报');
  });

  it('moves a headline to in progress when the document declares that state', () => {
    const text = '#+TODO: TODO DOING | DONE\n* TODO Write the report';

    expect(setTaskState(text, 1, 'doing')).toBe('#+TODO: TODO DOING | DONE\n* DOING Write the report');
  });

  it('leaves a headline alone when the document cannot say that state', () => {
    /*
     * Writing `DOING` into a file that never declared it would produce a task
     * Emacs does not see and OrgDown would stop counting, so the answer is to
     * change nothing rather than to invent a keyword.
     */
    const text = '#+TODO: TODO | DONE\n* TODO Write the report';

    expect(setTaskState(text, 1, 'doing')).toBe(text);
  });

  it('changes nothing when the line is not a task', () => {
    const text = 'just a line';

    expect(setTaskState(text, 0, 'done')).toBe(text);
    expect(setTaskState(text, 9, 'done')).toBe(text);
  });
});

describe('parsePlanningLine', () => {
  it('reads the shapes the corpus contains', () => {
    expect(parsePlanningLine('SCHEDULED: <2025-08-11 Mon>--<2025-08-13 Wed>').scheduled).toEqual({
      day: '2025-08-11',
      repeater: null,
    });
    expect(parsePlanningLine('SCHEDULED: [2025-08-07 Thu]').scheduled?.day).toBe('2025-08-07');
    expect(parsePlanningLine('scheduled:<2025-08-01 Fri>').scheduled?.day).toBe('2025-08-01');
  });

  it('reads CLOSED, which says when something was finished', () => {
    // This product writes it when a task is completed (`F-TPM-001` AC4) and Emacs
    // writes it when somebody presses a chord there, so it is read rather than
    // treated as somebody else's business.
    expect(parsePlanningLine('CLOSED: [2025-08-03 Sun 12:00]').closed).toEqual({
      day: '2025-08-03',
      time: '12:00',
    });
    // A day without a time is what an older file has, and it is still a fact.
    expect(parsePlanningLine('CLOSED: [2025-08-03 Sun]').closed).toEqual({
      day: '2025-08-03',
      time: null,
    });
  });

  it('reports nothing for a line that is not a planning line', () => {
    const nothing = { scheduled: null, deadline: null, closed: null };
    expect(parsePlanningLine('just some prose')).toEqual(nothing);
    expect(parsePlanningLine('')).toEqual(nothing);
  });
});

describe('toggleTaskKeyword', () => {
  it('switches a headline between TODO and DONE', () => {
    expect(toggleTaskKeyword('* TODO [#A] Write it :work:', 0, undefined, AT)).toBe(
      '* DONE [#A] Write it :work:\n  CLOSED: [2026-09-21 Mon 18:04]',
    );
    // And the other way takes the stamp away, because the task is open again.
    expect(
      toggleTaskKeyword('** DONE Ship it\n  CLOSED: [2026-09-21 Mon 18:04]', 0, undefined, AT),
    ).toBe('** TODO Ship it');
  });

  it('changes one word and leaves the line byte for byte otherwise', () => {
    const line = '*   TODO    [#B]  spaced   :tag:';

    expect(toggleTaskKeyword(line, 0, undefined, AT).split('\n')[0]).toBe(
      '*   DONE    [#B]  spaced   :tag:',
    );
  });

  it('does not touch a line that is not a task headline', () => {
    const content = '* Weekly report\n- [ ] a box';

    expect(toggleTaskKeyword(content, 0)).toBe(content);
    expect(toggleTaskKeyword(content, 1)).toBe(content);
    expect(toggleTaskKeyword(content, 9)).toBe(content);
  });

  it('finishes a headline that was in progress', () => {
    // Ticking the box on a `DOING` task means "done", not "back to the start".
    const text = '#+TODO: TODO DOING | DONE\n* DOING Write it';

    expect(toggleTaskKeyword(text, 1, undefined, AT)).toBe(
      '#+TODO: TODO DOING | DONE\n* DONE Write it\n  CLOSED: [2026-09-21 Mon 18:04]',
    );
  });
});
