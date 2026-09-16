import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import { SEED_MARKER, seedWorkspace } from './seed';
import type { WorkspaceDataset } from './dataset';

const DATASET: WorkspaceDataset = {
  name: 'demo',
  files: [
    { path: 'journal/2026/2026-09-14.org', text: '#+TITLE: 2026-09-14\n' },
    { path: 'notes/reading.org', text: '#+TITLE: Reading\n' },
  ],
};

describe('seedWorkspace', () => {
  it('writes the dataset and marks the carrier as seeded', async () => {
    const storage = createMemoryStorage();

    await expect(seedWorkspace(storage, DATASET)).resolves.toBe(true);

    await expect(storage.readText('notes/reading.org')).resolves.toContain('#+TITLE: Reading');
    await expect(storage.readText(SEED_MARKER)).resolves.toContain('"name": "demo"');
  });

  it('leaves a session alone when it is opened again', async () => {
    const storage = createMemoryStorage();
    await seedWorkspace(storage, DATASET);
    // What the user did while poking at the demo.
    await storage.writeText('notes/reading.org', '#+TITLE: Edited while poking\n');
    await storage.writeText('notes/extra.org', '#+TITLE: Extra\n');

    await expect(seedWorkspace(storage, DATASET)).resolves.toBe(false);

    // A dataset is a starting point, not a template that overwrites the session.
    await expect(storage.readText('notes/reading.org')).resolves.toContain('Edited while poking');
    await expect(storage.readText('notes/extra.org')).resolves.toContain('Extra');
  });

  it('puts the dataset back when asked to', async () => {
    const storage = createMemoryStorage();
    await seedWorkspace(storage, DATASET);
    await storage.writeText('notes/reading.org', 'changed');
    await storage.writeText('notes/extra.org', 'extra');

    await expect(seedWorkspace(storage, DATASET, { force: true })).resolves.toBe(true);

    await expect(storage.readText('notes/reading.org')).resolves.toContain('#+TITLE: Reading');
    // A reset is the whole dataset, not just the files it happens to mention.
    await expect(storage.readText('notes/extra.org')).resolves.toBeNull();
  });
});
