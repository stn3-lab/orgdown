import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EXPORT_LAYOUT,
  exportLayoutStyles,
  parseExportLayout,
  type ExportLayout,
} from './layout.ts';

/** A layout with the given changes applied over the defaults. */
const layoutWith = (patch: Partial<ExportLayout>): ExportLayout => ({
  ...DEFAULT_EXPORT_LAYOUT,
  ...patch,
});

describe('exportLayoutStyles', () => {
  it('defaults to the paper and look the exporter already had', () => {
    const css = exportLayoutStyles(DEFAULT_EXPORT_LAYOUT);

    // The default is the previous behaviour, byte for byte: an export that
    // quietly changed size after this feature landed would be a regression.
    expect(css).toContain('@page { size: A4; margin: 18mm; }');
    expect(css).toContain('--base-size: 16px; --leading: 1.7;');
    expect(css).toContain('@media (prefers-color-scheme: dark)');
  });

  it('turns the paper and writes the margins the user asked for', () => {
    const css = exportLayoutStyles(
      layoutWith({ page: 'letter', orientation: 'landscape', margin: 'wide' }),
    );

    expect(css).toContain('@page { size: Letter landscape; margin: 25mm; }');
  });

  it('names the paper the way CSS does, not the way the settings file does', () => {
    for (const [page, css] of [
      ['a4', 'A4'],
      ['a5', 'A5'],
      ['letter', 'Letter'],
      ['legal', 'Legal'],
    ] as const) {
      expect(exportLayoutStyles(layoutWith({ page }))).toContain(`size: ${css};`);
    }
  });

  it('gives each theme its own palette and its own colour scheme', () => {
    const auto = exportLayoutStyles(layoutWith({ theme: 'auto' }));
    expect(auto).toContain('color-scheme: light dark');
    // `auto` is the only theme that asks the reader what they use.
    expect(auto).toContain('@media (prefers-color-scheme: dark)');

    for (const theme of ['paper', 'night', 'serif'] as const) {
      const css = exportLayoutStyles(layoutWith({ theme }));
      expect(css).not.toContain('@media (prefers-color-scheme: dark)');
      expect(css).toContain(`color-scheme: ${theme === 'night' ? 'dark' : 'light'}`);
    }
  });

  it('prints black on white whatever the screen theme was', () => {
    // Ink does not come in dark mode, and a theme that forgot this would print
    // a white sheet of nothing.
    for (const theme of ['auto', 'paper', 'night', 'serif'] as const) {
      const css = exportLayoutStyles(layoutWith({ theme }));

      expect(css).toContain('--fg: #000000;');
      expect(css).toContain('--bg: #ffffff;');
      expect(css).toContain('break-inside: avoid');
    }
  });

  it('sizes the text, and moves the leading with it', () => {
    expect(exportLayoutStyles(layoutWith({ textSize: 'small' }))).toContain(
      '--base-size: 15px; --leading: 1.65;',
    );
    expect(exportLayoutStyles(layoutWith({ textSize: 'large' }))).toContain(
      '--base-size: 17.5px; --leading: 1.8;',
    );
  });

  it('keeps every colour in one place', () => {
    /*
     * A rule with a colour of its own is how four themes turn into four
     * stylesheets that disagree about a table border.
     */
    const withoutThemes = exportLayoutStyles(DEFAULT_EXPORT_LAYOUT).replace(
      /:root\s*\{[^}]*\}/g,
      '',
    );

    expect(withoutThemes).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});

describe('parseExportLayout', () => {
  it('keeps what it recognises and replaces what it does not', () => {
    // Written by an older version, or edited by hand: the words it still
    // understands survive, so one bad field does not reset the rest.
    expect(parseExportLayout({ theme: 'night', page: 'A3', textSize: 'large' })).toEqual({
      ...DEFAULT_EXPORT_LAYOUT,
      theme: 'night',
      textSize: 'large',
    });
  });

  it('falls back for anything that is not a layout at all', () => {
    expect(parseExportLayout(null)).toEqual(DEFAULT_EXPORT_LAYOUT);
    expect(parseExportLayout('a4')).toEqual(DEFAULT_EXPORT_LAYOUT);
    expect(parseExportLayout({ theme: 42 })).toEqual(DEFAULT_EXPORT_LAYOUT);
  });

  it('round-trips a complete layout', () => {
    const layout = layoutWith({
      theme: 'serif',
      page: 'legal',
      orientation: 'landscape',
      margin: 'narrow',
      textSize: 'small',
    });

    expect(parseExportLayout(JSON.parse(JSON.stringify(layout)))).toEqual(layout);
  });
});
