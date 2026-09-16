import { describe, expect, it, vi } from 'vitest';
import { createCommandRegistry, type Command } from './command';

const command = (overrides: Partial<Command> = {}): Command => ({
  id: 'journal.capture',
  title: '记一条',
  run: () => undefined,
  ...overrides,
});

describe('createCommandRegistry', () => {
  it('lists registered commands in registration order', () => {
    const registry = createCommandRegistry();
    registry.register('a', () => command({ id: 'a', title: '第一个' }));
    registry.register('b', () => command({ id: 'b', title: '第二个' }));

    expect(registry.list().map((entry) => entry.title)).toEqual(['第一个', '第二个']);
  });

  it('unregisters on request', () => {
    const registry = createCommandRegistry();
    const remove = registry.register('a', () => command({ id: 'a' }));

    remove();

    expect(registry.list()).toEqual([]);
  });

  it('does not let a stale registration tear down a newer one', () => {
    const registry = createCommandRegistry();
    const removeFirst = registry.register('a', () => command({ id: 'a' }));
    registry.register('a', () => command({ id: 'a', title: '替换后' }));

    removeFirst();

    expect(registry.list().map((entry) => entry.title)).toEqual(['替换后']);
  });

  it('always reads the latest command, so re-renders do not go stale', () => {
    const registry = createCommandRegistry();
    const run = vi.fn();
    let current = command({ run });
    registry.register('a', () => current);

    const later = vi.fn();
    current = command({ run: later });

    void registry.run('a');

    expect(later).toHaveBeenCalledTimes(1);
    expect(run).not.toHaveBeenCalled();
  });

  it('finds by id, title and keyword', () => {
    const registry = createCommandRegistry();
    registry.register('a', () =>
      command({ id: 'journal.exportMarkdown', title: '导出为 Markdown', keywords: ['md'] }),
    );

    expect(registry.find('export')).toHaveLength(1);
    expect(registry.find('导出')).toHaveLength(1);
    expect(registry.find('md')).toHaveLength(1);
    expect(registry.find('SETTINGS')).toEqual([]);
  });

  it('returns everything for an empty query', () => {
    const registry = createCommandRegistry();
    registry.register('a', () => command({ id: 'a' }));

    expect(registry.find('   ')).toHaveLength(1);
  });

  it('reports an unknown id instead of throwing', async () => {
    await expect(createCommandRegistry().run('missing')).resolves.toBe(false);
  });

  it('runs a command and lets failures surface', async () => {
    const registry = createCommandRegistry();
    registry.register('a', () =>
      command({
        run: () => {
          throw new Error('boom');
        },
      }),
    );

    await expect(registry.run('a')).rejects.toThrow('boom');
  });
});
