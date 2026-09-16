import { describe, expect, it } from 'vitest';
import { DEFAULT_EXPORT_LAYOUT, EXPORT_THEMES, exportLayoutStyles } from './layout.ts';
import { contributedThemeStyles, parseContributedThemes } from './themes.ts';

/** A whole theme, as a manifest would write one. */
const sepia = {
  id: 'sepia',
  name: '旧纸',
  colors: {
    background: '#f4ecd8',
    text: '#3b3226',
    accent: '#8b5e34',
    muted: '#6f6250',
    rule: '#ddd0b8',
    fill: '#ece2cc',
    code: '#ece2cc',
  },
};

describe('parseContributedThemes', () => {
  it('reads a whole theme', () => {
    const [theme] = parseContributedThemes([sepia], EXPORT_THEMES);

    expect(theme).toMatchObject({ id: 'sepia', name: '旧纸' });
    expect(theme?.colors.background).toBe('#f4ecd8');
  });

  it('keeps syntax colours when the plugin has an opinion', () => {
    const [theme] = parseContributedThemes(
      [{ ...sepia, syntax: { keyword: '#aa0000', string: '#00aa00' } }],
      EXPORT_THEMES,
    );

    expect(theme?.syntax).toEqual({ keyword: '#aa0000', string: '#00aa00' });
  });

  it('refuses a theme that is not a list of colours', () => {
    /*
     * A plugin hands over values, not a stylesheet (`ADR-0003`: a plugin asks,
     * the application writes). Anything that is not a hex colour is dropped, so
     * there is nothing a manifest could put into the page.
     */
    const missing = { ...sepia, id: 'half', colors: { ...sepia.colors, rule: undefined } };
    const css = { ...sepia, id: 'injected', colors: { ...sepia.colors, rule: 'red; } body{display:none' } };
    const keyword = { ...sepia, id: 'named', colors: { ...sepia.colors, rule: 'rebeccapurple' } };

    expect(parseContributedThemes([missing, css, keyword], EXPORT_THEMES)).toEqual([]);
  });

  it('refuses an id the application already uses', () => {
    // Silently replacing the application's own `paper` would make its themes
    // unpickable, and the id is the plugin's to choose.
    const clash = { ...sepia, id: 'paper' };

    expect(parseContributedThemes([clash], EXPORT_THEMES)).toEqual([]);
    expect(parseContributedThemes([{ ...sepia, id: 'Paper' }], EXPORT_THEMES)).toEqual([]);
  });

  it('refuses a name or an id a user or a setting could not hold', () => {
    expect(parseContributedThemes([{ ...sepia, name: '   ' }], EXPORT_THEMES)).toEqual([]);
    expect(parseContributedThemes([{ ...sepia, id: 'has space' }], EXPORT_THEMES)).toEqual([]);
    expect(parseContributedThemes([{ ...sepia, id: 'javascript:x' }], EXPORT_THEMES)).toEqual([]);
  });

  it('survives whatever else is in the manifest', () => {
    expect(parseContributedThemes(undefined, EXPORT_THEMES)).toEqual([]);
    expect(parseContributedThemes('sepia', EXPORT_THEMES)).toEqual([]);
    expect(parseContributedThemes([null, 7, sepia], EXPORT_THEMES)).toHaveLength(1);
  });
});

describe('contributedThemeStyles', () => {
  it('names the variables the stylesheet reads', () => {
    const [theme] = parseContributedThemes([sepia], EXPORT_THEMES);
    const css = contributedThemeStyles(theme!);

    expect(css).toContain('--bg: #f4ecd8;');
    expect(css).toContain('--fg: #3b3226;');
    expect(css).toContain('--accent: #8b5e34;');
    // A theme that says nothing about code inherits a light palette rather than
    // leaving syntax uncoloured.
    expect(css).toContain('--syntax-keyword: #ad3da4;');
  });
});

describe('the export layout with a contributed theme', () => {
  it('renders in the plugin’s colours when the layout asks for it', () => {
    const themes = parseContributedThemes([sepia], EXPORT_THEMES);
    const styles = exportLayoutStyles({ ...DEFAULT_EXPORT_LAYOUT, theme: 'sepia' }, themes);

    expect(styles).toContain('--bg: #f4ecd8;');
    // The built-in blocks are not in the stylesheet at all: the id is the
    // plugin's, and no built-in theme is standing in for it.
    expect(styles).not.toContain('#f7f4ee'); // paper
    expect(styles).not.toContain('#0f172a'); // night
    /*
     * Printing still resets the page to black on white, exactly as it does for
     * a built-in theme (`layout.ts`'s print layer, `ADR-0085`): a plugin's
     * colours are for reading on screen, and a document is a document.
     */
    expect(styles).toContain('@media print');
  });

  it('falls back rather than rendering an unstyled page', () => {
    /*
     * A theme whose plugin has been removed is a theme that is not there: the
     * export keeps looking like a document. Telling the user why is a row's
     * question, not this function's.
     */
    const styles = exportLayoutStyles({ ...DEFAULT_EXPORT_LAYOUT, theme: 'gone' }, []);

    expect(styles).toContain('--bg:');
    expect(styles).toContain('prefers-color-scheme'); // the `auto` block
  });
});
