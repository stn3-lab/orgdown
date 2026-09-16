/**
 * How an exported document looks and prints (`F-OI-002`).
 *
 * One stylesheet serves both outputs. An HTML export and a printed PDF are the
 * same document — the browser lays out the same HTML — so the choices are made
 * once here and the page rules travel inside the downloaded file. Someone who
 * mails an export and someone who prints it get the same page.
 *
 * The values are words the interface also offers, so a stored setting is
 * readable in `.orgdown/config.json` and an unknown one can be recognised and
 * replaced rather than trusted.
 */

import { contributedThemeStyles, type ContributedTheme } from './themes.ts';

/** The document's palette and type. */
export const EXPORT_THEMES = ['auto', 'paper', 'night', 'serif'] as const;
/** One of the themes this package ships. */
export type BuiltInExportTheme = (typeof EXPORT_THEMES)[number];
/**
 * A theme an export can be rendered in (`ADR-0160`).
 *
 * Ours, or one a plugin contributed: the id is a slug either way, and the list
 * of ids a workspace has is longer than the list this package ships. What the
 * built-ins are is still known — {@link EXPORT_THEMES} — so a caller can tell
 * one from a contributed theme without guessing.
 */
export type ExportTheme = string;

/**
 * Whether an id is one a setting may hold.
 *
 * A slug: letters, digits and dashes, starting with a letter. Deliberately the
 * same shape a contributed theme's id has (`themes.ts`), so a stored setting and
 * a manifest cannot disagree about what a theme is called.
 */
export const isThemeId = (value: unknown): value is ExportTheme =>
  typeof value === 'string' && /^[a-z][a-z0-9-]{0,40}$/u.test(value.trim().toLowerCase());

/** Paper size, as CSS names them. */
export const PAGE_SIZES = ['a4', 'a5', 'letter', 'legal'] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

export const PAGE_ORIENTATIONS = ['portrait', 'landscape'] as const;
export type PageOrientation = (typeof PAGE_ORIENTATIONS)[number];

/** How much paper the text leaves around itself. */
export const PAGE_MARGINS = ['narrow', 'normal', 'wide'] as const;
export type PageMargin = (typeof PAGE_MARGINS)[number];

/** Body text size, which also sets the leading. */
export const EXPORT_TEXT_SIZES = ['small', 'medium', 'large'] as const;
export type ExportTextSize = (typeof EXPORT_TEXT_SIZES)[number];

/** Everything an export needs to know about its own appearance. */
export interface ExportLayout {
  /** Palette and typeface. */
  readonly theme: ExportTheme;
  /** Paper size. */
  readonly page: PageSize;
  /** Which way the paper is turned. */
  readonly orientation: PageOrientation;
  /** Margin width. */
  readonly margin: PageMargin;
  /** Body text size. */
  readonly textSize: ExportTextSize;
}

/**
 * The layout used until the workspace asks for another one.
 *
 * `auto` follows the reader's system: the export was readable in either
 * appearance before any of this was configurable, and a default that suddenly
 * stopped doing that would be a regression dressed as a feature.
 */
export const DEFAULT_EXPORT_LAYOUT: ExportLayout = {
  theme: 'auto',
  page: 'a4',
  orientation: 'portrait',
  margin: 'normal',
  textSize: 'medium',
};

/** CSS names for the paper sizes. */
const PAGE_SIZE_CSS: Readonly<Record<PageSize, string>> = {
  a4: 'A4',
  a5: 'A5',
  letter: 'Letter',
  legal: 'Legal',
};

/** Margin width in millimetres. */
const MARGIN_MM: Readonly<Record<PageMargin, number>> = {
  narrow: 12,
  normal: 18,
  wide: 25,
};

/** Body size and leading, which move together so the text keeps its rhythm. */
const TEXT_SIZE_CSS: Readonly<Record<ExportTextSize, { readonly size: string; readonly leading: string }>> = {
  small: { size: '15px', leading: '1.65' },
  medium: { size: '16px', leading: '1.7' },
  large: { size: '17.5px', leading: '1.8' },
};

/*
 * The stylesheet is written against variables so a theme is a list of colours
 * rather than a second copy of every rule. A duplicated stylesheet is how two
 * exports of the same content end up disagreeing about a table border.
 */
const BASE_STYLES = `
:root {
  color-scheme: light dark;
  --bg: #f8fafc;
  --fg: #1e293b;
  --accent: #2563eb;
  --muted: #64748b;
  --rule: #e2e8f0;
  --fill: #f1f5f9;
  --code-bg: #e2e8f0;
  --syntax-keyword: #ad3da4;
  --syntax-string: #c41a16;
  --syntax-comment: #707f8c;
  --syntax-number: #1c00cf;
  --syntax-function: #4b21b0;
  --syntax-type: #0f6674;
  --syntax-invalid: #d70015;
  --font-body: Inter, "Source Han Sans", "Noto Sans SC", system-ui, sans-serif;
  --font-code: "JetBrains Mono", ui-monospace, monospace;
  --base-size: 16px;
  --leading: 1.7;
  --measure: 46rem;
}
body {
  margin: 0;
  padding: 3rem 1.5rem 6rem;
  background: var(--bg);
  color: var(--fg);
  font-family: var(--font-body);
  font-size: var(--base-size);
  line-height: var(--leading);
}
main { max-width: var(--measure); margin: 0 auto; }
h1, h2, h3, h4, h5, h6 { line-height: 1.3; font-weight: 600; }
h1 { font-size: 2rem; }
h2 { font-size: 1.5rem; margin-top: 2.5rem; }
h3 { font-size: 1.25rem; }
a { color: var(--accent); }
.tag { color: var(--accent); }
code {
  background: var(--code-bg);
  border-radius: 0.25rem;
  padding: 0.05rem 0.3rem;
  font-family: var(--font-code);
  font-size: 0.92em;
}
pre {
  background: var(--code-bg);
  border-radius: 0.75rem;
  padding: 1rem;
  overflow-x: auto;
}
pre code { background: none; padding: 0; }
blockquote {
  margin: 1rem 0;
  padding-left: 1rem;
  border-left: 3px solid var(--rule);
  color: var(--muted);
}
hr { border: none; border-top: 1px solid var(--rule); margin: 2rem 0; }
input[type="checkbox"] { margin-right: 0.4rem; }
table { border-collapse: collapse; margin: 1rem 0; }
th, td { border: 1px solid var(--rule); padding: 0.25rem 0.6rem; text-align: left; }
caption { caption-side: top; text-align: left; color: var(--muted); font-size: 0.92em; padding-bottom: 0.35rem; }
/*
 * A drawer is a section of the user's own text — a logbook, a note to self — so
 * it is marked as one and otherwise left alone.
 */
.drawer { margin: 1rem 0; padding: 0.75rem 1rem; border-left: 3px solid var(--rule); background: var(--fill); border-radius: 0 0.5rem 0.5rem 0; }
.drawer-name { margin: 0 0 0.35rem; font-size: 0.75rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
.caption { color: var(--muted); font-size: 0.92em; }
`;

/** The dark half of the `auto` theme, which follows the reader's system. */
const AUTO_DARK_STYLES = `
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #020617;
    --fg: #f1f5f9;
    --accent: #8b93ff;
    --muted: #94a3b8;
    --rule: #334155;
    --fill: #1e293b;
    --code-bg: #1e293b;
  --syntax-keyword: #ff7ab2;
  --syntax-string: #ff8170;
  --syntax-comment: #7f8c98;
  --syntax-number: #d9c97c;
  --syntax-function: #b281eb;
  --syntax-type: #6bdfff;
  --syntax-invalid: #ff453a;
  }
}
`;

/*
 * One block per theme. Each is the same set of variables, so a theme can be
 * judged by reading a list of six colours rather than by diffing stylesheets.
 */
const THEME_STYLES: Readonly<Record<ExportTheme, string>> = {
  auto: AUTO_DARK_STYLES,
  paper: `
:root {
  color-scheme: light;
  --bg: #f7f4ee;
  --fg: #1f1c18;
  --accent: #5856d6;
  --muted: #6b6459;
  --rule: #e2dbcd;
  --fill: #efe9dd;
  --code-bg: #efe9dd;
  --syntax-keyword: #ad3da4;
  --syntax-string: #c41a16;
  --syntax-comment: #707f8c;
  --syntax-number: #1c00cf;
  --syntax-function: #4b21b0;
  --syntax-type: #0f6674;
  --syntax-invalid: #d70015;
}
`,
  night: `
:root {
  color-scheme: dark;
  --bg: #0b1120;
  --fg: #e6eaf2;
  --accent: #9ba1ff;
  --muted: #93a1b8;
  --rule: #24304a;
  --fill: #151d30;
  --code-bg: #151d30;
  --syntax-keyword: #ff7ab2;
  --syntax-string: #ff8170;
  --syntax-comment: #7f8c98;
  --syntax-number: #d9c97c;
  --syntax-function: #b281eb;
  --syntax-type: #6bdfff;
  --syntax-invalid: #ff453a;
}
`,
  serif: `
:root {
  color-scheme: light;
  --bg: #ffffff;
  --fg: #111111;
  --accent: #2a4d8f;
  --muted: #555555;
  --rule: #dddddd;
  --fill: #f6f6f6;
  --code-bg: #f2f2f2;
  --syntax-keyword: #ad3da4;
  --syntax-string: #c41a16;
  --syntax-comment: #707f8c;
  --syntax-number: #1c00cf;
  --syntax-function: #4b21b0;
  --syntax-type: #0f6674;
  --syntax-invalid: #d70015;
  --font-body: Georgia, "Songti SC", "Source Han Serif SC", "Noto Serif SC", serif;
  --measure: 40rem;
}
`,
};

/*
 * Printing is how a PDF is produced (`F-OI-001` AC5): the browser's own "save
 * as PDF" lays text out better than anything this project would hand-roll, and
 * it keeps links clickable. A printed page is ink on paper whatever the screen
 * theme says, so the variables are reset to black on white here rather than
 * every theme carrying a print variant of itself.
 */
const PRINT_STYLES = `
@media print {
  :root {
    color-scheme: light;
    --bg: #ffffff;
    --fg: #000000;
    --accent: #000000;
    --muted: #333333;
    --rule: #999999;
    --fill: #f2f2f2;
    --code-bg: #f2f2f2;
  }
  body { background: none; color: var(--fg); padding: 0; }
  main { max-width: none; }
  a { color: var(--accent); }
  h2 { break-after: avoid; }
  h2, h3, pre, blockquote, li { break-inside: avoid; }
}
`;

/**
 * Reads a stored layout, replacing anything unusable with the default.
 *
 * Field by field rather than all or nothing: a configuration written by an
 * older version — or edited by hand — keeps the choices it still understands
 * instead of being thrown away for one unknown word.
 *
 * @param value - Parsed JSON, of any shape.
 * @returns A complete layout.
 */
export const parseExportLayout = (value: unknown): ExportLayout => {
  if (typeof value !== 'object' || value === null) {
    return DEFAULT_EXPORT_LAYOUT;
  }

  const record = value as {
    readonly theme?: unknown;
    readonly page?: unknown;
    readonly orientation?: unknown;
    readonly margin?: unknown;
    readonly textSize?: unknown;
  };
  const pick = <T extends string>(options: readonly T[], candidate: unknown, fallback: T): T =>
    typeof candidate === 'string' && (options as readonly string[]).includes(candidate)
      ? (candidate as T)
      : fallback;

  return {
    /*
     * A theme is a slug, not a membership test (`ADR-0160`): a workspace may
     * have a theme a plugin contributed, and the settings file has to keep it
     * even when that plugin is not loaded right now. What is *not* a theme is
     * anything that is not a slug, and that falls back rather than being carried
     * around as a word the renderer would then have to guess about.
     */
    theme: isThemeId(record.theme)
      ? record.theme.trim().toLowerCase()
      : DEFAULT_EXPORT_LAYOUT.theme,
    page: pick(PAGE_SIZES, record.page, DEFAULT_EXPORT_LAYOUT.page),
    orientation: pick(
      PAGE_ORIENTATIONS,
      record.orientation,
      DEFAULT_EXPORT_LAYOUT.orientation,
    ),
    margin: pick(PAGE_MARGINS, record.margin, DEFAULT_EXPORT_LAYOUT.margin),
    textSize: pick(EXPORT_TEXT_SIZES, record.textSize, DEFAULT_EXPORT_LAYOUT.textSize),
  };
};

/**
 * Builds the stylesheet for a layout.
 *
 * The page rules are part of the document rather than of the printing step, so
 * the same file prints the same way on someone else's machine.
 *
 * @param layout - Choices to render.
 * @returns CSS, ready for a `<style>` element.
 */
/**
 * How a code block's roles are coloured (`ADR-0064`).
 *
 * The class names come from `@orgdown/orgdown-code` and are the ones the screen
 * uses; the colours are the variables each theme declares above, and those are
 * the values in `packages/design-tokens/src/tokens.css`. A published page cannot
 * read our stylesheet, so the values are written out here — with this comment,
 * so the next person knows where to check them.
 */
const CODE_STYLES = `
pre code .text-syntax-keyword { color: var(--syntax-keyword); }
pre code .text-syntax-string { color: var(--syntax-string); }
pre code .text-syntax-comment { color: var(--syntax-comment); font-style: italic; }
pre code .text-syntax-number { color: var(--syntax-number); }
pre code .text-syntax-function { color: var(--syntax-function); }
pre code .text-syntax-type { color: var(--syntax-type); }
pre code .text-text-secondary { color: var(--muted); }
pre code .text-functional-error { color: var(--syntax-invalid); }
`;

export const exportLayoutStyles = (
  layout: ExportLayout,
  /**
   * Themes the workspace's plugins contributed (`ADR-0160`).
   *
   * Omitted means the built-in list is the whole list, which is what a caller
   * that has no workspace in hand — the command line, a test — has. A theme id
   * that is in neither list (a plugin that has since been removed) falls back to
   * the default: an unstyled page would be a worse answer than somebody else's
   * paper.
   */
  themes: readonly ContributedTheme[] = [],
): string => {
  const size = PAGE_SIZE_CSS[layout.page];
  const page =
    layout.orientation === 'landscape' ? `${size} landscape` : size;
  const text = TEXT_SIZE_CSS[layout.textSize];
  const contributed = themes.find((theme) => theme.id === layout.theme);

  return [
    BASE_STYLES,
    contributed === undefined
      ? (THEME_STYLES[layout.theme] ?? THEME_STYLES.auto)
      : contributedThemeStyles(contributed),
    CODE_STYLES,
    `:root { --base-size: ${text.size}; --leading: ${text.leading}; }`,
    `@page { size: ${page}; margin: ${MARGIN_MM[layout.margin]}mm; }`,
    PRINT_STYLES,
  ].join('\n');
};
