/**
 * Slash commands for insertion (`F-OE-015`).
 *
 * Typing `/` at the start of a line offers the elements a user can insert,
 * which is how an outliner stays keyboard-only without asking anyone to
 * memorise markup. The menu is contextual: it appears on the current line and
 * disappears the moment the fragment can no longer be a command.
 */

/**
 * What a command asks the host to do *instead* of writing text.
 *
 * `attach` — choose a file and put it in the document (`F-CI-002`, `F-OE-015`).
 * The command cannot carry the text for it: the file does not exist until the
 * user picks one, and the link is written by the same store the paste path uses.
 */
export type SlashCommandAction = 'attach';

/** One insertable element. */
export interface SlashCommand {
  /** What the user types after the slash. */
  readonly name: string;
  /** Label shown in the menu. */
  readonly label: string;
  /**
   * Text that replaces the `/name` fragment.
   *
   * A `‸` in the text marks where the caret should land, so a multi-line
   * insertion can put the user inside the block rather than after it. The marker
   * itself is never written. It is not `|` because a table is made of pipes, and
   * a marker that can be part of the text is a marker that can point at the
   * wrong character.
   *
   * Absent for a command that does something rather than write something
   * ({@link SlashCommandAction}).
   */
  readonly insert?: string;
  /** What the host must do, for a command that is not text. */
  readonly action?: SlashCommandAction;
  /**
   * The plugin this row runs, when it runs one (`F-OE-015`, `ADR-0159`).
   *
   * A third kind of row beside text and the file picker: the plugin's own
   * command, offered where the user is writing rather than only in the palette.
   * The row carries the id and nothing else — what a plugin *is* (its manifest,
   * its permissions, whether it is enabled) belongs to the store, and the menu is
   * a list of words to type.
   */
  readonly plugin?: string;
  /** Extra terms that should find this command. */
  readonly keywords?: readonly string[];
  /** Which section of the menu it belongs to ({@link SLASH_GROUP_LABELS}). */
  readonly group: SlashGroup;
}

/** The sections the menu is drawn in, in the order a writer meets them. */
export type SlashGroup = 'task' | 'list' | 'block' | 'document' | 'plugin';

/** What each section is called, in the menu's own words. */
export const SLASH_GROUP_LABELS: Readonly<Record<SlashGroup, string>> = {
  task: '任务',
  list: '列表',
  block: '块',
  document: '文档',
  plugin: '插件',
};

/** The order the sections are drawn in, whatever order the commands came in. */
const SLASH_GROUP_ORDER: readonly SlashGroup[] = ['task', 'list', 'block', 'document', 'plugin'];

/** Where a caret marker may appear in an insertion. */
const CARET_MARKER = '‸';

/**
 * The commands offered by the menu.
 *
 * Headings are deliberately absent. Inside a journal entry the content is
 * written indented under its own headline, so a `*` line is text, not
 * structure — offering `/h1` here would promise something Org does not do.
 * Headings belong to the standalone document editor, where they are real.
 */
export const SLASH_COMMANDS: readonly SlashCommand[] = [
  { name: 'todo', label: '待办', insert: '- [ ] ', keywords: ['task', '任务'], group: 'task' },
  { name: 'done', label: '已完成', insert: '- [X] ', keywords: ['checked', '完成'], group: 'task' },
  { name: 'bullet', label: '无序列表', insert: '- ', keywords: ['list', '列表'], group: 'list' },
  { name: 'number', label: '有序列表', insert: '1. ', keywords: ['ordered', '编号'], group: 'list' },
  {
    name: 'quote',
    label: '引用块',
    insert: '#+BEGIN_QUOTE\n‸\n#+END_QUOTE',
    keywords: ['quote'],
    group: 'block',
  },
  {
    name: 'code',
    label: '代码块',
    insert: '#+BEGIN_SRC\n‸\n#+END_SRC',
    keywords: ['src'],
    group: 'block',
  },
  /*
   * A table is a header row, a rule and one empty row, with the caret in the
   * first cell: the width of a column is decided by what is written in it, so
   * writing is the first thing that can happen.
   */
  {
    name: 'table',
    label: '表格',
    insert: '| ‸ |  |\n|---+---|\n|  |  |',
    keywords: ['table', '表格'],
    group: 'block',
  },
  {
    name: 'rule',
    label: '分隔线',
    insert: '-----',
    keywords: ['hr', 'divider', '分割线', '分隔线'],
    group: 'block',
  },
  /*
   * A picture is not text, so the command asks for one (`F-CI-002` AC4): the file
   * is stored the way a pasted one is, and the link lands where the slash was
   * (`ADR-0081`). It is offered by **both** writing surfaces as of `ADR-0116`: the
   * box takes a pasted screenshot, and a reader with only a keyboard had no way
   * to attach one at all — a menu that is narrower than the clipboard is a menu
   * that stops being the keyboard's answer.
   */
  {
    name: 'image',
    label: '图片',
    action: 'attach',
    keywords: ['image', '图片', '附件'],
    group: 'block',
  },
];

/**
 * A plugin's own row in the menu (`F-OE-015`, `ADR-0159`).
 *
 * Structural rather than typed on `PluginInfo`: this module is about words a
 * user types, and a plugin's manifest, permissions and enabledness belong to the
 * store that owns them. The two fields the menu needs are the two it takes.
 *
 * @param plugin - A plugin that asked to be run as a command.
 * @returns The row, in the menu's own shape.
 */
export const pluginSlashCommand = (plugin: {
  readonly id: string;
  readonly name: string;
}): SlashCommand => ({
  /*
   * The id is what is typed — `/word-count` — and the name is what is read, so a
   * plugin called 字数统计 is found by `/字数统计` and by `/word-count` alike.
   */
  name: plugin.id,
  label: plugin.name,
  keywords: ['plugin', '插件', plugin.id, plugin.name],
  group: 'plugin',
  plugin: plugin.id,
});

/**
 * The commands a document offers, which is the capture box's list plus
 * headings (`F-OE-015`).
 *
 * The difference is not a preference: inside a journal entry the content is
 * written under its own headline, so a `*` line there is text and offering
 * `/h1` would promise something Org does not do. A note *is* a document, and
 * its headings are real structure, which is exactly what someone writing one
 * wants to insert.
 */
export const DOCUMENT_SLASH_COMMANDS: readonly SlashCommand[] = [
  ...SLASH_COMMANDS,
  { name: 'h1', label: '一级标题', insert: '* ', keywords: ['heading', '标题'], group: 'document' },
  { name: 'h2', label: '二级标题', insert: '** ', keywords: ['heading', '标题'], group: 'document' },
  {
    name: 'h3',
    label: '三级标题',
    insert: '*** ',
    keywords: ['heading', '标题'],
    group: 'document',
  },
];

/** One section of the menu, with the commands that survived the filter. */
export interface SlashGroupSection {
  /** Which section this is. */
  readonly group: SlashGroup;
  /** What it is called. */
  readonly label: string;
  /** The commands in it, in the order they were given. */
  readonly commands: readonly SlashCommand[];
}

/**
 * The menu as the sections a reader scans, in a fixed order.
 *
 * A flat list of eleven rows asks the reader to read all eleven; sections let
 * them skip "list" when they want a block, and they cost one row each. Filtering
 * happens first, so a section with nothing in it is not drawn.
 *
 * @param commands - The filtered commands, in menu order.
 * @returns The sections that have something in them, in the order the menu draws
 *   them.
 */
export const groupedSlashCommands = (
  commands: readonly SlashCommand[],
): readonly SlashGroupSection[] =>
  SLASH_GROUP_ORDER.map((group) => ({
    group,
    label: SLASH_GROUP_LABELS[group],
    commands: commands.filter((command) => command.group === group),
  })).filter((section) => section.commands.length > 0);

/** The `/…` fragment the caret currently sits in. */
export interface SlashFragment {
  /** Text typed after the slash, without the slash itself. */
  readonly query: string;
  /** Offset of the slash. */
  readonly start: number;
  /** Offset of the caret, which is the end of the fragment. */
  readonly end: number;
}

/**
 * Finds the slash fragment under the caret.
 *
 * Only the start of a line triggers, which keeps paths and prose such as
 * `a/b` or `and/or` from opening a menu. Indentation is allowed so the menu
 * still works on a nested line.
 *
 * @param value - Current text.
 * @param caret - Caret offset.
 * @returns The fragment, or `null` when the caret is not in one.
 */
export const detectSlashFragment = (value: string, caret: number): SlashFragment | null => {
  const clamped = Math.max(0, Math.min(caret, value.length));
  const lineStart = value.lastIndexOf('\n', Math.max(clamped - 1, 0)) + 1;
  const match = /^(\s*)\/([^\s/]*)$/.exec(value.slice(lineStart, clamped));
  if (match === null) {
    return null;
  }
  return { query: match[2], start: lineStart + match[1].length, end: clamped };
};

/**
 * Filters the menu by what has been typed.
 * @param query - Fragment text without the slash.
 * @param commands - Commands to choose from; the capture box's set by default.
 * @returns Matching commands; everything when the query is empty.
 */
export const filterSlashCommands = (
  query: string,
  commands: readonly SlashCommand[] = SLASH_COMMANDS,
): readonly SlashCommand[] => {
  const needle = query.trim().toLowerCase();
  if (needle === '') {
    return commands;
  }
  return commands.filter((command) =>
    [command.name, command.label, ...(command.keywords ?? [])]
      .join(' ')
      .toLowerCase()
      .includes(needle),
  );
};

/** Text and caret produced by applying a command. */
export interface SlashApplication {
  readonly value: string;
  /** Where the caret should land once the text is in place. */
  readonly caret: number;
}

/**
 * The text a command inserts, and where the caret goes inside it.
 *
 * Split out from {@link applySlashCommand} because the editor inserts into a
 * range rather than rebuilding a value: both need the marker handled the same
 * way, and a second implementation of "where does the caret land" is a second
 * chance to put it in the wrong place.
 *
 * @param command - Command to insert.
 * @returns The text, and the caret offset within it.
 */
export const slashInsertion = (
  command: SlashCommand,
): { readonly text: string; readonly caret: number } => {
  /*
   * A command that acts rather than writes removes its own fragment and puts the
   * caret where the slash was: whatever the host inserts next lands exactly
   * there, which is the only place the user pointed at.
   */
  const insert = command.insert ?? '';
  const markerIndex = insert.indexOf(CARET_MARKER);
  const text = markerIndex === -1 ? insert : insert.replace(CARET_MARKER, '');

  return { text, caret: markerIndex === -1 ? text.length : markerIndex };
};

/**
 * Replaces a fragment with a command's insertion.
 * @param value - Current text.
 * @param fragment - Fragment to replace.
 * @param command - Command to apply.
 * @returns The new text and caret position.
 */
export const applySlashCommand = (
  value: string,
  fragment: SlashFragment,
  command: SlashCommand,
): SlashApplication => {
  const insertion = slashInsertion(command);

  return {
    value: value.slice(0, fragment.start) + insertion.text + value.slice(fragment.end),
    caret: fragment.start + insertion.caret,
  };
};
