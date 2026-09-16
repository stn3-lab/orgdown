import { describe, expect, it } from 'vitest';
import { readCorpusCases } from '@orgdown/orgdown-fixtures';
import {
  alignTable,
  analyzeHeading,
  continueList,
  extractReferences,
  extractTags,
  extractTasks,
  isCheckboxLine,
  isTableRule,
  parseOrgDocument,
  parsePlanningLine,
  rescheduleTask,
  tableCells,
  tokenizeOrgLine,
} from '@orgdown/orgdown-core';

/*
 * The corpus is shared with the extension and read through `@orgdown/fixtures`,
 * so neither package has to know the other's paths (`ADR-0031`). Reading it from
 * the app is deliberate: the app's editor is what the highlighting contract
 * belongs to, and this is the package that can compile a test touching the file
 * system without adding a Node dependency to a framework-free library.
 */
const CORPUS = await readCorpusCases();

describe('the ported Org corpus', () => {
  it('is there, and is big enough to mean something', () => {
    // A silently empty corpus would make every test below pass for the wrong
    // reason, which is the failure mode a corpus test has.
    expect(CORPUS.length).toBeGreaterThan(300);
  });
});

describe('highlighting never changes the text', () => {
  /*
   * The editor's whole promise: markup stays visible and is only made easier to
   * scan. If a token ever swallowed a character or overlapped another, the
   * rendered line would differ from the file — the one thing that must not
   * happen (ADR-0002).
   */
  it('reconstructs every line of every fixture', () => {
    const failures: string[] = [];

    for (const fixture of CORPUS) {
      for (const [index, line] of fixture.text.split('\n').entries()) {
        const tokens = tokenizeOrgLine(line);
        let cursor = 0;
        let rebuilt = '';

        for (const token of tokens) {
          if (token.start < cursor || token.end <= token.start || token.end > line.length) {
            failures.push(`${fixture.path}:${index + 1} has an unusable token range`);
            break;
          }
          rebuilt += line.slice(cursor, token.start);
          rebuilt += line.slice(token.start, token.end);
          cursor = token.end;
        }

        rebuilt += line.slice(cursor);
        if (rebuilt !== line) {
          failures.push(`${fixture.path}:${index + 1} was altered by highlighting`);
        }
      }
    }

    expect(failures).toEqual([]);
  });
});

describe('the structural parser on real documents', () => {
  it('keeps the source lines it was given, minus the final terminator', () => {
    for (const fixture of CORPUS) {
      /*
       * A file ends with a newline; the parser reports lines, not terminators.
       * The distinction matters because every range it hands back is an index
       * into these lines, and an off-by-one here would move an edit by a line.
       */
      expect(parseOrgDocument(fixture.text).lines.join('\n')).toBe(
        fixture.text.replace(/\n$/, ''),
      );
    }
  });

  it('reports heading ranges that are inside the document and nested', () => {
    const failures: string[] = [];

    for (const fixture of CORPUS) {
      const document = parseOrgDocument(fixture.text);
      const { lines, headings } = document;
      const stack: { level: number; subtreeEnd: number }[] = [];

      for (const heading of headings) {
        const line = lines[heading.line] ?? '';
        if (!/^\*+\s/.test(line)) {
          failures.push(`${fixture.path}:${heading.line + 1} is not a headline`);
        }
        if (heading.bodyStart !== heading.line + 1) {
          failures.push(`${fixture.path}:${heading.line + 1} has a body that does not follow it`);
        }
        if (heading.contentStart > heading.bodyEnd) {
          failures.push(`${fixture.path}:${heading.line + 1} has content that starts after it ends`);
        }
        if (heading.subtreeEnd > lines.length || heading.subtreeEnd <= heading.line) {
          failures.push(`${fixture.path}:${heading.line + 1} has a subtree outside the document`);
        }

        // A child can never end after its parent.
        while (stack.length > 0 && stack[stack.length - 1].level >= heading.level) {
          stack.pop();
        }
        const parent = stack[stack.length - 1];
        if (parent !== undefined && heading.subtreeEnd > parent.subtreeEnd) {
          failures.push(
            `${fixture.path}:${heading.line + 1} ends after its parent (${parent.subtreeEnd})`,
          );
        }
        stack.push(heading);
      }
    }

    expect(failures).toEqual([]);
  });

  it('reads the same headline level a reader would', () => {
    for (const fixture of CORPUS) {
      for (const heading of parseOrgDocument(fixture.text).headings) {
        const stars = /^(\*+)/.exec(fixture.text.split('\n')[heading.line] ?? '')?.[1] ?? '';
        expect(heading.level).toBe(stars.length);
      }
    }
  });
});

describe('extraction on real documents', () => {
  it('only ever reports things that are in the text', () => {
    for (const fixture of CORPUS) {
      for (const tag of extractTags(fixture.text)) {
        expect(fixture.text).toContain(tag);
      }
      for (const reference of extractReferences(fixture.text)) {
        expect(fixture.text).toContain(reference);
      }
      for (const task of extractTasks(fixture.text)) {
        const line = fixture.text.split('\n')[task.lineIndex] ?? '';
        // Org writes a task two ways, and the line it claims has to be the
        // shape it says it is.
        expect(line).toMatch(
          task.kind === 'checkbox'
            ? /^\s*(?:[-+*]|\d+[.)])\s+\[[ xX-]\]/
            : /^\*+\s+(?:TODO|DONE)\b/,
        );
        expect(line).toContain(task.text);
      }
    }
  });
});

describe('aligning the tables in the corpus', () => {
  /**
   * Every cell of every table *row*, trimmed.
   *
   * Rules are left out on purpose: rebuilding the separator from the column
   * widths is exactly what aligning is for, so comparing them would assert that
   * nothing happened.
   *
   * @param text - Document text.
   * @returns The cells, in reading order.
   */
  const cellsOf = (text: string): readonly string[] =>
    text
      .split('\n')
      .map((line) => (isTableRule(line) ? null : tableCells(line)))
      .filter((cells): cells is readonly string[] => cells !== null)
      .flat()
      .map((cell) => cell.trim());

  it('moves whitespace and nothing else', () => {
    const failures: string[] = [];

    for (const fixture of CORPUS) {
      /*
       * The malformed-syntax family is unparseable on purpose, and one of its
       * tables has a row of dashes where a rule would be — a shape Org itself
       * cannot tell apart from a separator.
       */
      if (fixture.path.startsWith('IT02-')) {
        continue;
      }
      /*
       * One fixture writes a whole table inside a cell, pipes and all. Org has
       * no way to put a pipe in a cell, so those pipes *are* column boundaries:
       * reading more columns is the correct answer, not a lost row.
       */
      if (fixture.path.endsWith('05-table-nested-table-as-cell-content.org')) {
        continue;
      }
      const lines = fixture.text.split('\n');
      const firstTableLine = lines.findIndex((line) => tableCells(line) !== null);
      if (firstTableLine < 0) {
        continue;
      }

      /*
       * Backwards, so the key never adds a row: the property under test is that
       * aligning rewrites the whitespace and leaves the writing alone.
       */
      const aligned = alignTable(fixture.text, { line: firstTableLine, column: 2 }, -1);
      if (aligned === null) {
        failures.push(`${fixture.path}: could not align`);
        continue;
      }
      if (cellsOf(aligned.text).join('\u0000') !== cellsOf(fixture.text).join('\u0000')) {
        failures.push(`${fixture.path}: cells changed`);
        continue;
      }
      const again = alignTable(aligned.text, { line: aligned.caret.line, column: 2 }, -1);
      if (again?.text !== aligned.text) {
        failures.push(`${fixture.path}: aligning twice changed it again`);
      }
    }

    expect(failures).toEqual([]);
  });
});

describe('the corpus\u2019s own completion stamps', () => {
  /*
   * The corpus is the other project's Org, written by somebody who uses Emacs:
   * `F10-planning-lines/03-simple-closed-planning-line.org` is a bare
   * `CLOSED: [2025-08-03 Sun 12:00]`. It is read here rather than assumed —
   * a completion this product writes has to read back like one Emacs wrote
   * (`F-TPM-001` AC4, `ADR-0041`).
   */
  it('reads a CLOSED line as the moment it names', () => {
    const found = CORPUS.find((entry) => entry.path === 'F10-planning-lines/03-simple-closed-planning-line.org');
    if (found === undefined) {
      throw new Error('The corpus must keep its simple closed planning line.');
    }

    expect(parsePlanningLine(found.text.trim()).closed).toEqual({
      day: '2025-08-03',
      time: '12:00',
    });
  });
});

describe('a repeating task on real documents', () => {
  /*
   * `F-TPM-005` makes one promise: the day inside a repeating timestamp moves
   * on, and nothing else in the file does. That is a property, so it is checked
   * against every fixture rather than argued case by case — the corpus is where
   * repeaters sit next to ranges, times, inactive timestamps and drawers.
   */
  const TIMESTAMPS = /<[^>]*>|\[[^\]]*\]/g;
  const REPEATER = /(\+\+?|\.\+)\d+[dwmy]/;
  const TODAY = '2026-06-01';

  /** The timestamps on a line that say the task comes back. */
  const repeating = (line: string): readonly string[] =>
    (line.match(TIMESTAMPS) ?? []).filter((stamp) => REPEATER.test(stamp));

  it('moves a day, and only a line that repeats', () => {
    const failures: string[] = [];

    for (const fixture of CORPUS) {
      const before = fixture.text.split('\n');

      /*
       * Only two lines in the corpus repeat, and the interesting probes are the
       * lines around them. Two arbitrary lines per file cover the other half of
       * the promise: a file with no repeater is never rewritten at all.
       */
      const probes = new Set<number>([0, before.length - 1, 1]);
      for (const [index, line] of before.entries()) {
        if (repeating(line).length > 0 && index > 0) {
          probes.add(index - 1);
        }
      }

      for (const index of probes) {
        const after = rescheduleTask(fixture.text, index, TODAY).split('\n');
        if (after.length !== before.length) {
          failures.push(`${fixture.path}: rescheduling at ${index} changed the line count`);
          continue;
        }

        const target = index + 1;
        const shouldMove = before[target] !== undefined && repeating(before[target] as string).length > 0;

        for (const [line, original] of before.entries()) {
          const rewritten = after[line] as string;
          const moved = rewritten !== original;

          if (line !== target && moved) {
            failures.push(`${fixture.path}:${line + 1} moved without being a planning line`);
          } else if (line === target && moved !== shouldMove) {
            failures.push(
              `${fixture.path}:${line + 1} ${shouldMove ? 'did not move' : 'moved without a repeater'}`,
            );
          }

          if (moved) {
            // Everything outside the timestamps — prose, indentation, tags — is
            // the user's, and a repeat is not a reason to touch it.
            if (rewritten.replace(TIMESTAMPS, '') !== original.replace(TIMESTAMPS, '')) {
              failures.push(`${fixture.path}:${line + 1} changed more than a timestamp`);
            }
            if ((rewritten.match(TIMESTAMPS) ?? []).length !== (original.match(TIMESTAMPS) ?? []).length) {
              failures.push(`${fixture.path}:${line + 1} changed how many timestamps it has`);
            }
          }
        }
      }
    }

    expect(failures).toEqual([]);
  });

  it('moves the planning line the corpus actually contains', () => {
    const fixture = CORPUS.find((item) =>
      item.path.endsWith('04-planning-line-with-repeater.org'),
    );
    if (fixture === undefined) {
      throw new Error('The corpus must keep its repeating planning line.');
    }

    // A real headline followed by the real line, a week after it was written:
    // one interval later, which is what a weekly promise means.
    const text = `* TODO Weekly review\n${fixture.text.trimEnd()}`;

    expect(rescheduleTask(text, 0, '2025-08-14')).toBe(
      '* TODO Weekly review\nSCHEDULED: <2025-08-21 Thu +1w>',
    );
  });
});

describe('the cases the corpus records as "not a list"', () => {
  /*
   * These five inputs are the other project's *negative* fixtures: each one is
   * something a parser is tempted to read as a list item and must not. They are
   * cheap to port and they catch exactly the mistakes a line-based reader
   * makes, so they are the part of the corpus worth asserting by hand.
   */
  const caseText = (file: string): string => {
    const found = CORPUS.find((entry) => entry.path === `F02-lists/${file}`);
    if (found === undefined) {
      throw new Error(`The corpus has no F02-lists/${file}. Run: node scripts/port-fixtures.mjs`);
    }
    return found.text.trim();
  };

  it('leaves a star bullet to the headlines', () => {
    const text = caseText('16-not-a-list-star-bullet.org');

    expect(analyzeHeading(text).isHeading).toBe(true);
    expect(extractTasks(text)).toEqual([]);
    expect(continueList(text, text.length)).toBeNull();
  });

  it('needs a space after the bullet, and an ASCII one', () => {
    expect(extractTasks(caseText('18-not-a-list-no-space-after-bullet.org'))).toEqual([]);
    expect(extractTasks(caseText('19-not-a-list-full-width-dash.org'))).toEqual([]);
  });

  it('does not read a horizontal rule as a list', () => {
    const text = caseText('20-not-a-list-horizontal-rule.org');

    expect(extractTasks(text)).toEqual([]);
    expect(tokenizeOrgLine(text)).toEqual([]);
  });

  it('does not read a checkbox with no space inside it', () => {
    expect(isCheckboxLine(caseText('21-not-a-list-checkbox-no-space.org'))).toBe(false);
  });
});
