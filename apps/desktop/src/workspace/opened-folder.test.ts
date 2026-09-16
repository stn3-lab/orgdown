import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { openedFolderOf } from './opened-folder.js';

/** A directory to open, and a file beside it that is not one. */
const fixture = (): { readonly root: string; readonly file: string } => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-open-'));
  const file = join(root, 'notes.txt');
  writeFileSync(file, 'not a folder', 'utf8');
  mkdirSync(join(root, 'Notes'));
  return { root, file };
};

describe('the folder the application was opened with', () => {
  it('reads a packaged launch: everything after the executable is the user’s', () => {
    const { root } = fixture();
    try {
      const notes = join(root, 'Notes');
      expect(openedFolderOf({ argv: ['/Applications/OrgDown.app/Contents/MacOS/OrgDown', notes], isPackaged: true })).toBe(notes);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('reads a checkout launch: `electron .` puts the app path in the arguments', () => {
    const { root } = fixture();
    try {
      const notes = join(root, 'Notes');
      // `pnpm dev` runs `electron .` from the package, so argv[1] is the app path
      // — reading it as a folder would adopt the application itself.
      expect(openedFolderOf({ argv: ['/path/to/electron', '.', notes], isPackaged: false })).toBe(notes);
      expect(openedFolderOf({ argv: ['/path/to/electron', '.'], isPackaged: false })).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('ignores switches, files and paths that are not there', () => {
    const { root, file } = fixture();
    try {
      const notes = join(root, 'Notes');
      expect(
        openedFolderOf({
          argv: ['/Applications/OrgDown.app/Contents/MacOS/OrgDown', '-psn_0_123456', file, join(root, 'gone'), notes],
          isPackaged: true,
        }),
      ).toBe(notes);
      // Nothing that is not a directory is ever adopted: `describeWorkspace`
      // owns that rule, and a file is not a workspace.
      expect(openedFolderOf({ argv: [file], isPackaged: true })).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('drops switches before counting, because that is how a tool starts it', () => {
    /*
     * The shape a real launch has: `electron --inspect=0
     * --remote-debugging-port=0 out/main.js <folder>`. Counting positions would
     * have taken `out/main.js` — and, in a checkout started as `electron
     * --inspect . <folder>`, the current directory — as the folder to open.
     */
    const { root } = fixture();
    try {
      const notes = join(root, 'Notes');
      expect(
        openedFolderOf({
          argv: [
            '/path/to/electron',
            '--inspect=0',
            '--remote-debugging-port=0',
            '/repo/apps/desktop/out/main.js',
            notes,
          ],
          isPackaged: false,
        }),
      ).toBe(notes);
      expect(
        openedFolderOf({
          argv: ['/path/to/electron', '--inspect', '.', notes],
          isPackaged: false,
        }),
      ).toBe(notes);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('says nothing when the launch carried nothing', () => {
    expect(openedFolderOf({ argv: [], isPackaged: true })).toBeNull();
    expect(
      openedFolderOf({ argv: ['/Applications/OrgDown.app/Contents/MacOS/OrgDown'], isPackaged: true }),
    ).toBeNull();
  });
});
