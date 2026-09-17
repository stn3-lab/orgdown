import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  MAX_REMEMBERED_WORKSPACES,
  NO_WORKSPACE,
  SHELL_CONFIG_FILE,
  describeWorkspace,
  readShellConfig,
  rememberedWorkspaces,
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
      await writeShellConfig(directory, { workspace: '/Users/san/Notes', workspaces: [] });

      expect(await readShellConfig(directory)).toEqual({
        workspace: '/Users/san/Notes',
        workspaces: ['/Users/san/Notes'],
      });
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

describe('the folders this installation has worked in', () => {
  it('keeps the current one first, and remembers the ones before it', async () => {
    /*
     * `F-OE-005` US3, `ADR-0252`: a person has more than one workspace, and the
     * switcher is built from this list. The order is the point — the folder you
     * are in is the first thing a menu should offer to leave.
     */
    const directory = userDataNow();
    try {
      await writeShellConfig(directory, {
        workspace: '/Users/san/Work',
        workspaces: ['/Users/san/Notes'],
      });
      expect(await readShellConfig(directory)).toEqual({
        workspace: '/Users/san/Work',
        workspaces: ['/Users/san/Work', '/Users/san/Notes'],
      });

      await writeShellConfig(directory, {
        workspace: '/Users/san/Notes',
        workspaces: ['/Users/san/Work', '/Users/san/Notes'],
      });
      // Moving back is not a second entry.
      expect(await readShellConfig(directory)).toEqual({
        workspace: '/Users/san/Notes',
        workspaces: ['/Users/san/Notes', '/Users/san/Work'],
      });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('reads a file from before the list existed as the one folder it names', async () => {
    const directory = userDataNow();
    try {
      writeFileSync(
        join(directory, SHELL_CONFIG_FILE),
        JSON.stringify({ version: 1, workspace: '/Users/san/Notes' }),
        'utf8',
      );

      expect(await readShellConfig(directory)).toEqual({
        workspace: '/Users/san/Notes',
        workspaces: ['/Users/san/Notes'],
      });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('bounds the list, because a menu is a shortcut and not a manager', () => {
    const many = Array.from({ length: 20 }, (_, index) => `/Users/san/W${String(index)}`);
    const kept = rememberedWorkspaces(many, '/Users/san/W20');

    expect(kept).toHaveLength(MAX_REMEMBERED_WORKSPACES);
    expect(kept[0]).toBe('/Users/san/W20');
    expect(new Set(kept).size).toBe(kept.length);
  });

  it('leaves out what is not a path at all', () => {
    // A file edited by hand, or a version that wrote blanks: nothing is guessed.
    expect(rememberedWorkspaces(['  ', '/a', '/a', ''], null)).toEqual(['/a']);
    expect(rememberedWorkspaces([], null)).toEqual([]);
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
