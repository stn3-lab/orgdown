import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { test } from 'node:test';
import { PLUGINS_DIRECTORY, PLUGINS_FILE } from './registry.ts';
import { runPlugin } from './run.ts';

/**
 * The example *import* plugin, run for real (`ADR-0163`).
 *
 * `examples/zotero-csv` is the repository's own answer to "a format the
 * application does not read": a Zotero CSV export in, one Org note out, and a
 * report of what it could not carry. This file starts it the way the
 * application does — the same manifest reader, the same permission checks, the
 * same stdin and stdout — so the import half of the protocol is an executable
 * specification rather than a paragraph.
 *
 * A real process on purpose (`ADR-0125` §5.4): every other test in this folder
 * hands `runPlugin` a child that answers what the test says, which would pass
 * even if the example were broken.
 */
const EXAMPLE = fileURLToPath(new URL('../../../../examples/zotero-csv', import.meta.url));

/**
 * A workspace with the example installed and enabled.
 *
 * @param t - Test context, used to clean up afterwards.
 * @returns The workspace path.
 */
const workspace = (t: { after: (fn: () => void) => void }): string => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-example-import-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, PLUGINS_DIRECTORY), { recursive: true });
  mkdirSync(join(root, '.orgdown'), { recursive: true });
  mkdirSync(join(root, 'notes'), { recursive: true });
  cpSync(EXAMPLE, join(root, PLUGINS_DIRECTORY, 'zotero-csv'), { recursive: true });
  writeFileSync(
    join(root, PLUGINS_FILE),
    JSON.stringify({ version: 1, enabled: ['zotero-csv'] }),
  );
  return root;
};

/** A small export, in the shape Zotero writes: quoted cells, commas inside. */
const EXPORT = [
  'Key,Item Type,Author,Publication Year,Title,Publication Title,DOI,Url,Abstract Note',
  'AAAA1234,journalArticle,Ada Lovelace,1950,"A note on loops, and why they stop",Notes on Computing,10.1000/x,https://example.test/x,<p>A paper about the shape of a loop.</p>',
  'BBBB5678,book,Grace Hopper,1960,编译器的第一年,,,,"没有 DOI, 也没有链接"',
].join('\n');

test('the example import plugin reads a Zotero CSV export into a note', async (t) => {
  const root = workspace(t);

  const result = await runPlugin({
    workspace: root,
    id: 'zotero-csv',
    importFile: { name: '我的文库.csv', bytes: new TextEncoder().encode(EXPORT) },
    trigger: 'import',
  });

  assert.equal('error' in result, false, JSON.stringify(result));
  const answer = result as {
    readonly text: string;
    readonly kept: readonly { readonly reason: string; readonly text: string }[];
  };

  // The file's own name is the title, and each item is a heading.
  assert.match(answer.text, /#\+TITLE: 我的文库/u);
  assert.match(answer.text, /\* A note on loops, and why they stop/u);
  assert.match(answer.text, /\* 编译器的第一年/u);
  // The fields it found, in the words a reader recognises.
  assert.match(answer.text, /- 作者：Ada Lovelace/u);
  assert.match(answer.text, /- 年份：1950/u);
  assert.match(answer.text, /- DOI：10\.1000\/x/u);
  // A comma inside a quoted cell is a comma, not a column.
  assert.match(answer.text, /A paper about the shape of a loop\./u);
  // The abstract arrives as writing; the markup around it is reported.
  assert.deepEqual(answer.kept, [{ reason: 'html', text: '<p>A paper about the shape of a loop.</p>' }]);
  // The second item has no DOI and no URL, so neither line is written.
  assert.equal(answer.text.includes('- DOI：\n'), false);
});

test('a CSV that is not the format it claims is a failure, not an empty note', async (t) => {
  /*
   * The moment a plugin is asked for a file it cannot read, the honest answer is
   * to say so: an empty `text` would let the application import a spreadsheet as
   * a blank note and never mention what happened.
   */
  const root = workspace(t);

  const result = await runPlugin({
    workspace: root,
    id: 'zotero-csv',
    importFile: { name: '账本.csv', bytes: new TextEncoder().encode('日期,金额\n2026-01-01,12\n') },
    trigger: 'import',
  });

  assert.equal('error' in result, true);
  assert.match((result as { readonly error: string }).error, /没有正常结束/u);
  assert.match((result as { readonly error: string }).error, /没有 Title 这一列/u);
});
