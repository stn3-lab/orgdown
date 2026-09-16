/**
 * Themes a plugin contributes (`F-DP-003` US5, `ADR-0160`).
 *
 * The fourth ring of the plugin boundary is *declarative extension*: a plugin
 * hands over **data**, and the host renders it (`plugin-architecture-review.md`
 * §1). The interface's own theme is not that — a plugin does not run inside this
 * process, so nothing it says can restyle the application — and the export is,
 * because an exported page is text this package writes.
 *
 * What arrives is a list of **colours**, not CSS: seven values with fixed names,
 * in hex, validated here before anything is rendered. A plugin that could write
 * the stylesheet would be a plugin writing the application's output, which is
 * the line `ADR-0003` draws (a plugin asks, the application writes).
 */

import type { ExportTheme } from './layout.ts';

/**
 * The colours a contributed theme declares.
 *
 * The same variables the built-in themes set (`layout.ts`), minus the syntax
 * ones: a theme is a page's surface, and a plugin that also wants to colour code
 * can say so — the two lists are checked the same way.
 */
export const CONTRIBUTED_THEME_COLORS = [
  'background',
  'text',
  'accent',
  'muted',
  'rule',
  'fill',
  'code',
] as const;

/** One colour a theme declares. */
export type ContributedThemeColor = (typeof CONTRIBUTED_THEME_COLORS)[number];

/** One theme a plugin contributes. */
export interface ContributedTheme {
  /** What the setting stores, and what the plugin calls it. */
  readonly id: ExportTheme;
  /** What the user reads in the list. */
  readonly name: string;
  /** The surface colours, by the names above. */
  readonly colors: Readonly<Record<ContributedThemeColor, string>>;
  /** Syntax colours, when the plugin has an opinion about them. */
  readonly syntax?: Readonly<Record<string, string>> | undefined;
}

/**
 * A colour, as this package accepts one.
 *
 * Hex only. `rgb()`, `hsl()` and CSS keywords are all reasonable in a stylesheet
 * and all of them are strings a plugin would then be writing; a theme is a list
 * of values, and a value that cannot be anything else is a value that cannot
 * inject anything.
 */
const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/iu;

/** An id a setting can hold: a slug, and nothing that reads like a scheme. */
const THEME_ID = /^[a-z][a-z0-9-]{0,40}$/u;

/** Whether a value is a colour this package renders. */
const isColor = (value: unknown): value is string => typeof value === 'string' && HEX_COLOR.test(value);

/**
 * Reads the themes out of a manifest, keeping the ones that are whole.
 *
 * Tolerant per theme and strict per field, the way the plugin registry reads a
 * manifest (`ADR-0143`): a theme missing a colour is not a theme, and dropping
 * one is better than rendering a page with half a palette. An id that collides
 * with a built-in theme is dropped too — silently replacing `paper` with somebody
 * else's paper would make the application's own themes unpickable.
 *
 * @param raw - Whatever the manifest said, unread.
 * @param builtIn - Ids the application already uses.
 * @returns The themes that can be rendered, in the order they were declared.
 */
export const parseContributedThemes = (
  raw: unknown,
  builtIn: readonly string[] = [],
): readonly ContributedTheme[] => {
  if (!Array.isArray(raw)) {
    return [];
  }

  const taken = new Set(builtIn);
  const themes: ContributedTheme[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) {
      continue;
    }
    const record = entry as {
      readonly id?: unknown;
      readonly name?: unknown;
      readonly colors?: unknown;
      readonly syntax?: unknown;
    };
    const id = typeof record.id === 'string' ? record.id.trim().toLowerCase() : '';
    const name = typeof record.name === 'string' ? record.name.trim() : '';
    if (!THEME_ID.test(id) || name === '' || taken.has(id)) {
      continue;
    }

    const colors = readColors(record.colors, CONTRIBUTED_THEME_COLORS);
    if (colors === null) {
      continue;
    }
    const syntax = readSyntax(record.syntax);

    taken.add(id);
    themes.push({
      id,
      name,
      colors: colors as Readonly<Record<ContributedThemeColor, string>>,
      ...(syntax === null ? {} : { syntax }),
    });
  }
  return themes;
};

/**
 * Reads one colour table, where every key has to be there.
 *
 * @param raw - What the manifest said.
 * @param keys - The names that have to be there.
 * @returns The table, or `null` when it is not one.
 */
const readColors = (raw: unknown, keys: readonly string[]): Record<string, string> | null => {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const colors: Record<string, string> = {};
  for (const key of keys) {
    if (!isColor(record[key])) {
      return null;
    }
    colors[key] = (record[key] as string).toLowerCase();
  }
  return colors;
};

/**
 * Reads the syntax colours, which are a plugin's own business.
 *
 * Unlike the surface, these are **partial on purpose**: a theme that wants its
 * comments green should not have to restate six other colours it is happy with,
 * and each one it does state is validated the same way. Anything that is not a
 * colour, or a syntax entry this package does not know, is dropped — the reader
 * keeps what it can render and says nothing about the rest.
 *
 * @param raw - What the manifest said.
 * @returns The colours it named, or `null` when it named none.
 */
const readSyntax = (raw: unknown): Record<string, string> | null => {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const colors: Record<string, string> = {};
  for (const key of SYNTAX_KEYS) {
    const value = record[key];
    if (isColor(value)) {
      colors[key] = value.toLowerCase();
    }
  }
  return Object.keys(colors).length === 0 ? null : colors;
};

/** The syntax roles a theme may colour (`ADR-0064`'s own list). */
const SYNTAX_KEYS = ['keyword', 'string', 'comment', 'number', 'function', 'type', 'invalid'] as const;

/**
 * The theme as the stylesheet needs it: the variables `layout.ts` reads.
 *
 * The names are the export's own (`--bg`, `--fg`, …) rather than the manifest's,
 * so a plugin describes a *page* and this package decides what a page is. A
 * theme that says nothing about syntax inherits the light `auto` palette, which
 * is what a reader of a light page expects code to look like.
 *
 * @param theme - A validated theme.
 * @returns A CSS block, ready to join into the stylesheet.
 */
export const contributedThemeStyles = (theme: ContributedTheme): string => {
  /*
   * A theme states what it wants and inherits the rest: the light `auto` palette
   * is what a reader of a light page expects code to look like, and a plugin
   * changing one syntax colour should not have to restate seven.
   */
  const syntax = { ...DEFAULT_SYNTAX, ...(theme.syntax ?? {}) };
  return `
:root {
  color-scheme: light;
  --bg: ${theme.colors.background};
  --fg: ${theme.colors.text};
  --accent: ${theme.colors.accent};
  --muted: ${theme.colors.muted};
  --rule: ${theme.colors.rule};
  --fill: ${theme.colors.fill};
  --code-bg: ${theme.colors.code};
  --syntax-keyword: ${syntax.keyword};
  --syntax-string: ${syntax.string};
  --syntax-comment: ${syntax.comment};
  --syntax-number: ${syntax.number};
  --syntax-function: ${syntax.function};
  --syntax-type: ${syntax.type};
  --syntax-invalid: ${syntax.invalid};
}
`;
};

/** What a contributed theme's code is coloured with when it says nothing. */
const DEFAULT_SYNTAX: Readonly<Record<string, string>> = {
  keyword: '#ad3da4',
  string: '#c41a16',
  comment: '#7f8c98',
  number: '#1c00cf',
  function: '#4b21b0',
  type: '#0b4f79',
  invalid: '#ff0000',
};
