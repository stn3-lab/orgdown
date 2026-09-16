import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  corpusDirectory,
  readCorpusCases,
  readCorpusSuites,
  workspacePath,
  workspacesDirectory,
} from './index.ts';

describe('the corpus', () => {
  it('is here, and is big enough to mean something', async () => {
    /*
     * A silently empty corpus would make every test that reads it pass for the
     * wrong reason, which is the one failure mode a fixture directory has.
     */
    const cases = await readCorpusCases();

    expect(existsSync(corpusDirectory)).toBe(true);
    expect(cases.length).toBeGreaterThan(300);
  });

  it('keeps the suites the extension writes', async () => {
    const suites = await readCorpusSuites();

    expect(suites).toContain('F09-drawers');
    expect(suites).toContain('F11-timestamps');
    expect(suites.length).toBeGreaterThan(20);
  });

  it('never carries third-party documentation', async () => {
    const cases = await readCorpusCases();

    /*
     * The GNU Org manual and guide are under the GFDL and are deliberately not
     * ported (`corpus/INDEX.md`): a corpus this repository redistributes should
     * be this repository's to license.
     */
    expect(cases.map((entry) => entry.path).some((path) => path.startsWith('000'))).toBe(false);
  });

  it('names every case by its suite, so a failure can be opened', async () => {
    const cases = await readCorpusCases();

    for (const entry of cases) {
      expect(entry.path, entry.path).toMatch(/^[^/]+\/[^/]+\.org$/);
      expect(entry.text.trim(), entry.path).not.toBe('');
    }
  });
});

describe('the workspaces', () => {
  it('hands out a workspace by name', () => {
    expect(workspacesDirectory.endsWith('workspaces')).toBe(true);
    expect(workspacePath('demo')).toBe(`${workspacesDirectory}/demo`);
    expect(existsSync(workspacePath('demo'))).toBe(true);
  });

  it('holds a workspace an application can open', () => {
    // The demo workspace is a workspace, not a fixture object: bucket files and
    // notes, in the layout `ADR-0007` describes.
    expect(existsSync(workspacePath('demo') + '/journal')).toBe(true);
    expect(existsSync(workspacePath('demo') + '/notes')).toBe(true);
  });
});
