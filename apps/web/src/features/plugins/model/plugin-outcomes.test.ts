import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import { createJournalRepository } from '@/entities/journal-entry/api/journal-repository';
import { applyPluginResult, type PluginOutcomeTarget } from './plugin-outcomes';

/** Local-time constructor so assertions do not depend on the machine timezone. */
const at = (year: number, month: number, day: number, hour = 9, minute = 15): string =>
  new Date(year, month - 1, day, hour, minute).toISOString();

/**
 * The writers, with everything this test does not exercise answering nothing.
 *
 * @param overrides - The parts this test cares about.
 * @returns The target to hand `applyPluginResult`.
 */
const outcomesWith = (overrides: Partial<PluginOutcomeTarget> = {}): PluginOutcomeTarget => ({
  write: async () => undefined,
  create: async () => undefined,
  update: async () => undefined,
  readProduced: async () => [],
  rememberProduced: async () => undefined,
  ...overrides,
});

describe('applyPluginResult', () => {
  it('hands the plugin id to the entry writer, so the entry can remember it', async () => {
    /*
     * `ADR-0161`: the application writes what a plugin proposes (`ADR-0036`),
     * and the writer is told **whose** proposal it is. The id is what travels,
     * not the name: a name is what a list shows and an id is what survives a
     * rename.
     */
    const written: { readonly text: string; readonly proposedBy: string }[] = [];

    const applied = await applyPluginResult(
      'word-count',
      { text: '', writes: [], captures: ['把昨天那篇也读一遍'], creates: [] },
      outcomesWith({
        write: async (text, proposedBy) => {
          written.push({ text, proposedBy });
        },
      }),
    );

    expect(written).toEqual([{ text: '把昨天那篇也读一遍', proposedBy: 'word-count' }]);
    expect(applied.written).toBe(1);
  });

  it('writes the proposer into the file through the ordinary journal writer', async () => {
    /*
     * The whole point of the property is that it is **in the text** — the plugin
     * name is nowhere in the entry, and a rebuild from the files must be able to
     * say again who proposed what (`ADR-0002`). So this test wires the real
     * repository in as the writer and reads the bucket back.
     */
    const storage = createMemoryStorage({}, () => Date.parse(at(2026, 9, 7)));
    const repository = createJournalRepository(storage, 'weekly', {
      now: () => at(2026, 9, 7),
    });

    await applyPluginResult(
      'word-count',
      { text: '', writes: [], captures: ['把昨天那篇也读一遍'], creates: [] },
      outcomesWith({
        write: async (text, proposedBy) => {
          await repository.capture(text, { proposedBy });
        },
      }),
    );

    await expect(storage.readText('journal/2026/2026-09-07.org')).resolves.toContain(
      ':PROPOSED_BY: word-count',
    );
  });
});
