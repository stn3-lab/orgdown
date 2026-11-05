import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  listWorkspaceFiles,
  readWorkspaceBytes,
  readWorkspaceText,
  removeWorkspaceFile,
  resolveInsideWorkspace,
  workspaceFileMtime,
  workspaceFingerprintDigest,
  writeWorkspaceBytes,
  writeWorkspaceText,
} from './files.js';

/** A workspace with one note and one journal bucket. */
const workspaceNow = (): string => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-shell-'));
  mkdirSync(join(root, 'notes'), { recursive: true });
  mkdirSync(join(root, 'journal', '2026'), { recursive: true });
  writeFileSync(join(root, 'notes', 'reading.org'), '#+TITLE: Reading\n\n间隔重复\n', 'utf8');
  writeFileSync(join(root, 'journal', '2026', '2026-09-14.org'), '#+TITLE: day\n', 'utf8');
  return root;
};

describe('resolveInsideWorkspace', () => {
  it('turns a workspace path into an absolute one', () => {
    expect(resolveInsideWorkspace('/w', 'notes/a.org')).toBe('/w/notes/a.org');
  });

  it('refuses anything that could leave the workspace', () => {
    // The shell is the process that would actually do the damage, so the rule is
    // enforced here and not only in the browser adapter.
    for (const path of ['/etc/passwd', '../outside.org', 'notes/../../x', '', 'notes\\a.org', 'a//b']) {
      expect(() => resolveInsideWorkspace('/w', path), path).toThrow();
    }
  });
});

describe('the file surface', () => {
  it('lists files recursively, configuration included', async () => {
    const root = workspaceNow();
    try {
      mkdirSync(join(root, '.orgdown'), { recursive: true });
      writeFileSync(join(root, '.orgdown', 'config.json'), '{}', 'utf8');

      // `.orgdown/` is part of the workspace — the seeding marker, the settings,
      // the conversation history — so listing it is not an accident, and the
      // adapters in the browser do the same.
      expect(await listWorkspaceFiles(root)).toEqual([
        '.orgdown/config.json',
        'journal/2026/2026-09-14.org',
        'notes/reading.org',
      ]);
      expect(await listWorkspaceFiles(root, 'notes')).toEqual(['notes/reading.org']);
      expect(await listWorkspaceFiles(root, 'nowhere')).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('reads and writes text, and answers null for a file that is not there', async () => {
    const root = workspaceNow();
    try {
      expect(await readWorkspaceText(root, 'notes/reading.org')).toContain('间隔重复');
      expect(await readWorkspaceText(root, 'notes/nope.org')).toBeNull();

      // Creating a note is writing into a directory that may not exist yet.
      await writeWorkspaceText(root, 'notes/深一点的/新.org', '* 新\n');
      expect(await readWorkspaceText(root, 'notes/深一点的/新.org')).toBe('* 新\n');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('does not let concurrent writes share one temporary file', async () => {
    const root = workspaceNow();
    try {
      const contents = Array.from(
        { length: 24 },
        (_, index) => `#+TITLE: Reading ${String(index)}\n`,
      );

      await expect(
        Promise.all(
          contents.map((text) => writeWorkspaceText(root, '.orgdown/config.json', text)),
        ),
      ).resolves.toHaveLength(contents.length);

      expect(contents).toContain(await readWorkspaceText(root, '.orgdown/config.json'));
      expect(readdirSync(join(root, '.orgdown')).filter((name) => name.endsWith('.orgdown-tmp'))).toEqual(
        [],
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('carries bytes for attachments', async () => {
    const root = workspaceNow();
    try {
      const bytes = new Uint8Array([0, 1, 2, 250]);
      await writeWorkspaceBytes(root, 'journal/attachments/a.png', bytes);

      expect(Array.from((await readWorkspaceBytes(root, 'journal/attachments/a.png')) ?? [])).toEqual([
        0, 1, 2, 250,
      ]);
      expect(await readWorkspaceBytes(root, 'journal/attachments/missing.png')).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('deletes a file, and says nothing when it was already gone', async () => {
    const root = workspaceNow();
    try {
      await removeWorkspaceFile(root, 'notes/reading.org');
      expect(await readWorkspaceText(root, 'notes/reading.org')).toBeNull();
      await expect(removeWorkspaceFile(root, 'notes/reading.org')).resolves.toBeUndefined();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('answers with a modification time, or nothing when there is no file', async () => {
    const root = workspaceNow();
    try {
      const at = await workspaceFileMtime(root, 'notes/reading.org');
      expect(typeof at).toBe('number');
      expect(await workspaceFileMtime(root, 'notes/nope.org')).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('workspaceFingerprintDigest', () => {
  it('changes when the text changes, and not when an attachment arrives', async () => {
    const root = workspaceNow();
    try {
      const before = await workspaceFingerprintDigest(root);
      expect(await workspaceFingerprintDigest(root)).toBe(before);

      writeFileSync(join(root, 'notes', 'reading.org'), '#+TITLE: Reading\n\n改过了\n', 'utf8');
      const after = await workspaceFingerprintDigest(root);
      expect(after).not.toBe(before);

      await writeWorkspaceBytes(root, 'journal/attachments/p.png', new Uint8Array([1]));
      expect(await workspaceFingerprintDigest(root)).toBe(after);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('leaves the application’s own directory out', async () => {
    /*
     * Settings and version snapshots live in `.orgdown/` and this application
     * writes them all the time. A fingerprint that stamped them reported every
     * save as a change made elsewhere (`ADR-0294`).
     */
    const root = workspaceNow();
    try {
      const before = await workspaceFingerprintDigest(root);
      await writeWorkspaceText(root, '.orgdown/config.json', '{"version":1}');
      await writeWorkspaceText(root, '.orgdown/history/notes/reading.org/2026-10-31T000000Z.org', 'old');
      expect(await workspaceFingerprintDigest(root)).toBe(before);

      // The text somebody actually writes is still stamped.
      await writeWorkspaceText(root, 'notes/reading.org', '#+TITLE: Reading\n\nnew\n');
      expect(await workspaceFingerprintDigest(root)).not.toBe(before);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
