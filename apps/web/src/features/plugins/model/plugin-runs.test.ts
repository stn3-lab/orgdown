import { describe, expect, it } from 'vitest';
import type { PluginInfo } from '@/shared/api/plugin-bridge';
import {
  captureWatchers,
  pluginCommandId,
  pluginCommandKeywords,
  pluginCommandTitle,
  runWants,
  wakesOn,
} from './plugin-runs';

const plugin = (overrides: Partial<PluginInfo> = {}): PluginInfo => ({
  id: 'word-count',
  name: '字数统计',
  version: '1.0.0',
  description: '',
  permissions: ['workspace:read'],
  enabled: true,
  triggers: [],
  config: {},
  configFile: '.orgdown/plugins/word-count/config.json',
  schedule: null,
  lastRun: null,
  // A fixture declares no version requirement and matches (`ADR-0143`).
  engines: null,
  compatible: true,
  ...overrides,
});

describe('captureWatchers', () => {
  it('wakes the enabled plugins that asked for a capture, and only those', () => {
    /*
     * Two facts, and both have to hold: the manifest asked (`ADR-0134`) and the
     * user turned it on (`ADR-0065`). Either one missing is a program this
     * application does not start.
     */
    const watchers = captureWatchers([
      plugin({ id: 'asked', triggers: ['capture'] }),
      plugin({ id: 'disabled', triggers: ['capture'], enabled: false }),
      plugin({ id: 'command-only', triggers: ['command'] }),
      plugin({ id: 'silent' }),
    ]);

    expect(watchers.map((one) => one.id)).toEqual(['asked']);
  });
});

describe('wakesOn', () => {
  it('is about the trigger asked for and the switch as it stands', () => {
    expect(wakesOn(plugin({ triggers: ['command'] }), 'command')).toBe(true);
    expect(wakesOn(plugin({ triggers: ['command'] }), 'capture')).toBe(false);
    expect(wakesOn(plugin({ triggers: ['command'], enabled: false }), 'command')).toBe(false);
  });
});

describe('a plugin command', () => {
  it('is namespaced, and says out loud that a plugin provides it', () => {
    /*
     * Namespaced so a plugin can never take a command id from the application —
     * the registry is shared — and titled so the palette tells the truth about
     * which of the two a user is trusting.
     */
    expect(pluginCommandId(plugin())).toBe('plugin.word-count');
    expect(pluginCommandTitle(plugin())).toBe('插件：字数统计');
    expect(pluginCommandKeywords(plugin())).toEqual([
      'plugin',
      '插件',
      'word-count',
      '字数统计',
    ]);
  });
});

describe('runWants', () => {
  it('reads what a run asked for, which is not what it did', () => {
    // A plugin does not write (`ADR-0036`): these are the sentences a person has
    // to see, and an empty answer is a plugin with nothing to say.
    expect(
      runWants({
        text: '好',
        writes: [{ path: 'notes/a.org', content: '…' }],
        captures: ['一件小事', '另一件'],
        creates: [{ path: 'journal/attachments/提纲.md', text: '…' }],
      }),
    ).toEqual({
      writes: ['notes/a.org'],
      captures: ['一件小事', '另一件'],
      creates: ['journal/attachments/提纲.md'],
    });
    expect(runWants({ text: '', writes: [], captures: [], creates: [] })).toEqual({
      writes: [],
      captures: [],
      creates: [],
    });
  });
});
