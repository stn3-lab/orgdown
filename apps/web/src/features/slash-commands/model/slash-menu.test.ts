import { describe, expect, it } from 'vitest';
import {
  pluginSlashCommand,
  DOCUMENT_SLASH_COMMANDS,
  SLASH_COMMANDS,
  applySlashCommand,
  detectSlashFragment,
  filterSlashCommands,
  groupedSlashCommands,
  slashInsertion,
  type SlashCommand,
} from './slash-menu';

const todo = SLASH_COMMANDS.find((command) => command.name === 'todo');
const code = SLASH_COMMANDS.find((command) => command.name === 'code');

describe('detectSlashFragment', () => {
  it('detects a fragment at the start of a line', () => {
    expect(detectSlashFragment('/tod', 4)).toEqual({ query: 'tod', start: 0, end: 4 });
  });

  it('detects a fragment on an indented line', () => {
    expect(detectSlashFragment('  /todo', 7)).toEqual({ query: 'todo', start: 2, end: 7 });
  });

  it('detects a fragment after a line break', () => {
    expect(detectSlashFragment('first\n/do', 9)).toEqual({ query: 'do', start: 6, end: 9 });
  });

  it('ignores a slash in the middle of a line', () => {
    // `and/or` and file paths must not open a menu.
    expect(detectSlashFragment('and/or', 7)).toBeNull();
    expect(detectSlashFragment('see ./notes/a.md', 17)).toBeNull();
  });

  it('closes once the fragment can no longer be a command', () => {
    expect(detectSlashFragment('/todo ', 6)).toBeNull();
    expect(detectSlashFragment('/todo/x', 7)).toBeNull();
  });

  it('matches an empty fragment right after the slash', () => {
    expect(detectSlashFragment('/', 1)).toEqual({ query: '', start: 0, end: 1 });
  });
});

describe('filterSlashCommands', () => {
  it('returns everything for an empty query', () => {
    expect(filterSlashCommands('')).toHaveLength(SLASH_COMMANDS.length);
  });

  it('matches by name, label and keyword', () => {
    expect(filterSlashCommands('tod').map((command) => command.name)).toEqual(['todo']);
    expect(filterSlashCommands('待办').map((command) => command.name)).toEqual(['todo']);
    expect(filterSlashCommands('task').map((command) => command.name)).toEqual(['todo']);
  });

  it('is case-insensitive', () => {
    expect(filterSlashCommands('CODE').map((command) => command.name)).toEqual(['code']);
  });

  it('returns nothing when nothing matches', () => {
    expect(filterSlashCommands('zzz')).toEqual([]);
  });
});

describe('applySlashCommand', () => {
  it('replaces the fragment and leaves the caret after the insertion', () => {
    if (todo === undefined) {
      throw new Error('Fixture command must exist.');
    }

    const fragment = detectSlashFragment('/tod', 4);
    if (fragment === null) {
      throw new Error('Fixture fragment must be detected.');
    }

    expect(applySlashCommand('/tod', fragment, todo)).toEqual({
      value: '- [ ] ',
      caret: 6,
    });
  });

  it('keeps text that followed the fragment', () => {
    if (todo === undefined) {
      throw new Error('Fixture command must exist.');
    }

    // The caret sits mid-line, so the rest of the line must survive.
    const fragment = detectSlashFragment('/tod buy milk', 4);
    if (fragment === null) {
      throw new Error('Fixture fragment must be detected.');
    }

    expect(applySlashCommand('/tod buy milk', fragment, todo).value).toBe('- [ ]  buy milk');
  });

  it('places the caret inside a multi-line insertion', () => {
    if (code === undefined) {
      throw new Error('Fixture command must exist.');
    }

    const fragment = detectSlashFragment('/code', 5);
    if (fragment === null) {
      throw new Error('Fixture fragment must be detected.');
    }

    const result = applySlashCommand('/code', fragment, code);

    expect(result.value).toBe('#+BEGIN_SRC\n\n#+END_SRC');
    // On the blank line between the two markers, not after everything.
    expect(result.value.slice(0, result.caret).endsWith('#+BEGIN_SRC\n')).toBe(true);
  });
});

describe('DOCUMENT_SLASH_COMMANDS', () => {
  it('offers the capture box’s commands plus headings', () => {
    // Everything the entry composer has, and then the headings a document adds.
    expect(DOCUMENT_SLASH_COMMANDS).toEqual(
      expect.arrayContaining(SLASH_COMMANDS.map((command) => command)),
    );
    expect(DOCUMENT_SLASH_COMMANDS.map((command) => command.name)).toEqual(
      expect.arrayContaining(['h1', 'h2', 'h3']),
    );
  });

  it('offers every heading level as Org stars', () => {
    const levelOf = (name: string) =>
      DOCUMENT_SLASH_COMMANDS.find((command) => command.name === name)?.insert;

    expect(levelOf('h1')).toBe('* ');
    expect(levelOf('h2')).toBe('** ');
    expect(levelOf('h3')).toBe('*** ');
  });

  it('tells the capture box nothing about headings', () => {
    /*
     * Inside an entry a `*` line is text, not structure, so the composer must
     * keep offering the shorter list — the two surfaces differ on purpose.
     */
    expect(SLASH_COMMANDS.map((command) => command.name)).not.toContain('h1');
    expect(filterSlashCommands('h1')).toEqual([]);
  });

  it('filters the document list by heading terms', () => {
    expect(filterSlashCommands('h2', DOCUMENT_SLASH_COMMANDS).map((c) => c.name)).toEqual(['h2']);
    expect(filterSlashCommands('标题', DOCUMENT_SLASH_COMMANDS).map((c) => c.name)).toEqual([
      'h1',
      'h2',
      'h3',
    ]);
  });
});

describe('slashInsertion', () => {
  it('puts the caret at the end when there is no marker', () => {
    const h2 = DOCUMENT_SLASH_COMMANDS.find((command) => command.name === 'h2');
    if (h2 === undefined) {
      throw new Error('Fixture command must exist.');
    }

    expect(slashInsertion(h2)).toEqual({ text: '** ', caret: 3 });
  });

  it('puts the caret between the markers of a quote block', () => {
    const quote = SLASH_COMMANDS.find((command) => command.name === 'quote');
    if (quote === undefined) {
      throw new Error('Fixture command must exist.');
    }

    const insertion = slashInsertion(quote);

    // The marker is a placement instruction, never part of the text.
    expect(insertion.text).toBe('#+BEGIN_QUOTE\n\n#+END_QUOTE');
    expect(insertion.text.slice(0, insertion.caret).endsWith('#+BEGIN_QUOTE\n')).toBe(true);
  });
});

describe('the menu’s sections', () => {
  it('draws the commands in sections, in a fixed order', () => {
    /*
     * Eleven rows in one list asks the reader to read eleven (`ADR-0116`); the
     * sections let them skip the ones they are not looking for, and the order is
     * the order a writer meets them rather than the order the file happens to
     * declare.
     */
    const sections = groupedSlashCommands(SLASH_COMMANDS);

    expect(sections.map((section) => section.label)).toEqual(['任务', '列表', '块']);
    expect(sections[2]?.commands.map((command) => command.name)).toEqual([
      'quote',
      'code',
      'table',
      'rule',
      'image',
    ]);
    // Headings are a document's business, so their section appears there only.
    expect(groupedSlashCommands(SLASH_COMMANDS).some((section) => section.group === 'document')).toBe(
      false,
    );
    expect(
      groupedSlashCommands(DOCUMENT_SLASH_COMMANDS).map((section) => section.label),
    ).toEqual(['任务', '列表', '块', '文档']);
  });

  it('drops a section with nothing left in it after a filter', () => {
    const sections = groupedSlashCommands(filterSlashCommands('标题', DOCUMENT_SLASH_COMMANDS));

    expect(sections.map((section) => section.label)).toEqual(['文档']);
    expect(sections[0]?.commands.map((command) => command.name)).toEqual(['h1', 'h2', 'h3']);
  });

  it('gives every command a section', () => {
    // A command with no section would be invisible: it would filter in and then
    // be drawn nowhere.
    for (const command of DOCUMENT_SLASH_COMMANDS) {
      expect(command.group).toBeTruthy();
    }
  });
});

describe('the elements a document is made of', () => {
  const find = (name: string): SlashCommand => {
    const command = DOCUMENT_SLASH_COMMANDS.find((candidate) => candidate.name === name);
    if (command === undefined) {
      throw new Error(`Fixture command ${name} must exist.`);
    }
    return command;
  };

  it('offers a table, a rule and a picture', () => {
    // The three `F-OE-015` named and did not have.
    expect(DOCUMENT_SLASH_COMMANDS.map((command) => command.name)).toEqual(
      expect.arrayContaining(['table', 'rule', 'image']),
    );
    expect(filterSlashCommands('表格').map((command) => command.name)).toEqual(['table']);
    expect(filterSlashCommands('分割线').map((command) => command.name)).toEqual(['rule']);
    /*
     * `/图片` is offered by **both** writing surfaces as of `ADR-0116`: the box
     * takes a pasted screenshot, and a reader with only a keyboard had no way to
     * attach anything at all.
     */
    expect(filterSlashCommands('图片').map((command) => command.name)).toEqual(['image']);
    expect(
      filterSlashCommands('图片', DOCUMENT_SLASH_COMMANDS).map((command) => command.name),
    ).toEqual(['image']);
  });

  it('writes a table with the caret in its first cell', () => {
    const insertion = slashInsertion(find('table'));

    /*
     * The marker is `‸` rather than `|` exactly for this: a table is made of
     * pipes, and a marker that can be part of the text is a marker that can
     * point at the wrong character.
     */
    expect(insertion.text).toBe('|  |  |\n|---+---|\n|  |  |');
    expect(insertion.text.slice(0, insertion.caret)).toBe('| ');
  });

  it('writes a rule', () => {
    expect(slashInsertion(find('rule'))).toEqual({ text: '-----', caret: 5 });
  });

  it('asks for a file instead of writing one', () => {
    const image = find('image');

    // Nothing to write: the host opens a picker, and the link lands where the
    // slash was (`ADR-0081`).
    expect(image.action).toBe('attach');
    expect(slashInsertion(image)).toEqual({ text: '', caret: 0 });

    const fragment = detectSlashFragment('/图片', 3);
    if (fragment === null) {
      throw new Error('Fixture fragment must be detected.');
    }
    expect(applySlashCommand('/图片', fragment, image)).toEqual({ value: '', caret: 0 });
  });
});

/*
 * A plugin's row (`F-OE-015`, `ADR-0159`): the same menu, a third kind of row.
 */
describe('plugin rows', () => {
  const row = pluginSlashCommand({ id: 'word-count', name: '字数统计' });

  it('carries the id to run and the name to read', () => {
    expect(row).toEqual({
      name: 'word-count',
      label: '字数统计',
      keywords: ['plugin', '插件', 'word-count', '字数统计'],
      group: 'plugin',
      plugin: 'word-count',
    });
  });

  it('is found by its name, its id or the word 插件', () => {
    const commands = [pluginSlashCommand({ id: 'word-count', name: '字数统计' })];

    expect(filterSlashCommands('字数', commands)).toHaveLength(1);
    expect(filterSlashCommands('word', commands)).toHaveLength(1);
    expect(filterSlashCommands('插件', commands)).toHaveLength(1);
    expect(filterSlashCommands('别的', commands)).toEqual([]);
  });

  it('is offered in a section of its own, after the document ones', () => {
    const sections = groupedSlashCommands([...DOCUMENT_SLASH_COMMANDS, row]);

    expect(sections.map((section) => section.label).at(-1)).toBe('插件');
    expect(sections.at(-1)?.commands).toEqual([row]);
  });

  it('takes its fragment away and leaves the caret where the slash was', () => {
    // A plugin writes nothing by itself (`ADR-0036`): the row removes the words
    // the user typed to ask for it, and the entry stays exactly as it was.
    const value = '今天读完了《人月神话》 /字数';
    const applied = applySlashCommand(value, { query: '字数', start: 12, end: 15 }, row);

    expect(applied.value).toBe('今天读完了《人月神话》 ');
    expect(applied.caret).toBe(12);
  });
});
