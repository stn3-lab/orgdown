import { describe, expect, it } from 'vitest';
import { EXPORT_THEMES } from '@orgdown/orgdown-export';
import type { PluginInfo } from '@/shared/api/plugin-bridge';
import { contributedThemesOf } from './contributed-themes';

/** A plugin, with the fields this reader looks at. */
const plugin = (overrides: Partial<PluginInfo> & { readonly id: string }): PluginInfo => ({
  name: `插件 ${overrides.id}`,
  version: '1.0.0',
  description: '',
  permissions: [],
  enabled: true,
  triggers: [],
  config: {},
  configFile: `.orgdown/plugins/${overrides.id}/config.json`,
  lastRun: null,
  engines: null,
  compatible: true,
  schedule: null,
  ...overrides,
});

/** A theme a manifest could declare. */
const theme = (id: string, name: string) => ({
  id,
  name,
  colors: {
    background: '#f4ecd8',
    text: '#3b3226',
    accent: '#8b5e34',
    muted: '#6f6250',
    rule: '#ddd0b8',
    fill: '#ece2cc',
    code: '#ece2cc',
  },
});

describe('contributedThemesOf', () => {
  it('takes the themes of the plugins that are on, and says whose they are', () => {
    const themes = contributedThemesOf([
      plugin({ id: 'sepia-plugin', name: '旧纸主题', themes: [theme('sepia', '旧纸')] }),
    ]);

    expect(themes).toHaveLength(1);
    expect(themes[0]).toMatchObject({ id: 'sepia', name: '旧纸', source: '旧纸主题' });
  });

  it('leaves out a plugin the user turned off', () => {
    /*
     * Being on is permission to be asked (`ADR-0065`), and a row in a list is a
     * way of being asked. A theme is data and costs nothing to withhold.
     */
    const themes = contributedThemesOf([
      plugin({ id: 'off', enabled: false, themes: [theme('sepia', '旧纸')] }),
    ]);

    expect(themes).toEqual([]);
  });

  it('gives an id to one plugin only, across plugins as well as within one', () => {
    // Two radios with the same label and two meanings is not a choice anybody
    // can make; the first plugin in the list keeps the id.
    const themes = contributedThemesOf([
      plugin({ id: 'a', name: 'A', themes: [theme('sepia', '旧纸'), theme('sepia', '也旧纸')] }),
      plugin({ id: 'b', name: 'B', themes: [theme('sepia', '别人的旧纸'), theme('dusk', '暮')] }),
    ]);

    expect(themes.map((entry) => [entry.id, entry.source])).toEqual([
      ['sepia', 'A'],
      ['dusk', 'B'],
    ]);
  });

  it('never lets a plugin take a built-in theme’s id', () => {
    const themes = contributedThemesOf([
      plugin({ id: 'a', themes: [{ ...theme('paper', '假纸感') }] }),
    ]);

    expect(themes).toEqual([]);
    expect(EXPORT_THEMES).toContain('paper');
  });

  it('reads a manifest that says nothing about themes as saying nothing', () => {
    expect(contributedThemesOf([plugin({ id: 'plain' })])).toEqual([]);
    expect(contributedThemesOf([])).toEqual([]);
  });
});
