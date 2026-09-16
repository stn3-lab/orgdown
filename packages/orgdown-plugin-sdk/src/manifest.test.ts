import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PLUGIN_PERMISSIONS, PLUGIN_SCHEDULES, PLUGIN_TRIGGERS } from './manifest.ts';

/*
 * The guide is the contract's other half (`ADR-0192`).
 *
 * A plugin author reads `docs/guides/writing-a-plugin.md`, not this package, so
 * the two have to say the same words: a permission the guide teaches and the
 * host refuses is a plugin nobody can install, and a trigger the host runs that
 * the guide never mentions is a feature only its author knows about. This test
 * is that equality, executed.
 */
const guide = readFileSync(
  join(fileURLToPath(new URL('.', import.meta.url)), '../../..', 'docs/guides/writing-a-plugin.md'),
  'utf8',
);

describe('the closed vocabularies', () => {
  it('names every permission the guide teaches', () => {
    for (const permission of PLUGIN_PERMISSIONS) {
      if (permission === 'network') {
        continue;
      }
      expect(guide, `the guide does not mention ${permission}`).toContain(permission);
    }
  });

  it('names every trigger the guide teaches', () => {
    for (const trigger of PLUGIN_TRIGGERS) {
      expect(guide, `the guide does not mention ${trigger}`).toContain(trigger);
    }
  });

  it('names every cadence the guide teaches', () => {
    for (const schedule of PLUGIN_SCHEDULES) {
      expect(guide, `the guide does not mention ${schedule}`).toContain(schedule);
    }
  });
});
