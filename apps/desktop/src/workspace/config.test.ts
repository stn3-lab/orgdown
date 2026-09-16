import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  NO_WORKSPACE,
  SHELL_CONFIG_FILE,
  describeWorkspace,
  readShellConfig,
  writeShellConfig,
} from './config.js';

/** A directory to stand in for the shell's user-data folder. */
const userDataNow = (): string => mkdtempSync(join(tmpdir(), 'orgdown-shell-config-'));

describe('the shell remembers which folder it works in', () => {
  it('starts with nothing chosen', async () => {
    const directory = userDataNow();
    try {
      expect(await readShellConfig(directory)).toEqual(NO_WORKSPACE);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('remembers the folder the user picked', async () => {
    const directory = userDataNow();
    try {
      await writeShellConfig(directory, { workspace: '/Users/san/Notes' });

      expect(await readShellConfig(directory)).toEqual({ workspace: '/Users/san/Notes' });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('reads a file somebody edited by hand as nothing chosen', async () => {
    const directory = userDataNow();
    try {
      writeFileSync(join(directory, SHELL_CONFIG_FILE), 'not json', 'utf8');
      expect(await readShellConfig(directory)).toEqual(NO_WORKSPACE);

      writeFileSync(join(directory, SHELL_CONFIG_FILE), '{"workspace":"   "}', 'utf8');
      expect(await readShellConfig(directory)).toEqual(NO_WORKSPACE);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

describe('describeWorkspace', () => {
  it('names a folder that is there', () => {
    const root = mkdtempSync(join(tmpdir(), 'orgdown-workspace-'));
    try {
      expect(describeWorkspace(root)).toEqual({ path: root, name: root.split('/').pop() });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('answers nothing for a folder that was moved or never chosen', () => {
    // People move folders; the window should open with the menu item that fixes
    // it rather than the shell failing to start.
    expect(describeWorkspace(null)).toBeNull();
    expect(describeWorkspace('')).toBeNull();
    expect(describeWorkspace('/nowhere/at/all')).toBeNull();
  });

  it('treats a file as nothing to open', () => {
    const root = mkdtempSync(join(tmpdir(), 'orgdown-file-'));
    try {
      const file = join(root, 'a.org');
      mkdirSync(root, { recursive: true });
      writeFileSync(file, '* a\n', 'utf8');

      // A file exists, and the caller asked for a workspace: answering with it
      // would be a folder that is not one.
      expect(describeWorkspace(file)).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
