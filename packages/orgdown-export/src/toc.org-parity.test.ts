import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { captionedElements, captionedRowText } from './toc.ts';

/*
 * The same document, numbered by **the real thing** (`ADR-0198`).
 *
 * "Which tables does Org call Table 1" is not a question the manual answers
 * exactly — it is a question about a program, and the answer is what that
 * program prints. So the rules in `toc.ts` were measured rather than read: a
 * caption is what earns a number, an uncaptioned table keeps the next number
 * for the table below it, and the count runs through the whole document instead
 * of restarting at every section. This file is that measurement, kept runnable:
 *
 * ```bash
 * emacs --version          # GNU Emacs 31.1, the version measured here
 * pnpm --filter @orgdown/orgdown-export test toc.org-parity
 * ```
 *
 * Emacs is not a dependency of this repository, so the file is skipped when
 * `emacs` is not on `PATH` (the same arrangement `include.org-parity.test.ts`
 * uses). What it proves when it does run is the only thing a compatibility rule
 * can be checked against.
 */

/** Whether the machine running the tests can answer the question at all. */
const emacs = (() => {
  try {
    execFileSync('emacs', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

/** The directory the measurement runs in, cleaned up when the file is done. */
const work = mkdtempSync(join(tmpdir(), 'orgdown-toc-parity-'));

afterAll(() => {
  rmSync(work, { recursive: true, force: true });
});

/**
 * One document that puts every case in one place: a named table with no
 * caption, a captioned table with no name, a table with both, a captioned
 * source block, and an example block (which Org does **not** number).
 */
const DOCUMENT = [
  '#+TITLE: Two lists',
  '',
  '#+TOC: tables',
  '',
  '#+TOC: listings',
  '',
  '* One',
  '',
  '#+NAME: named-only',
  '| a |',
  '| 1 |',
  '',
  '#+CAPTION: first caption',
  '| b |',
  '| 2 |',
  '',
  '* Two',
  '',
  '#+NAME: both',
  '#+CAPTION: second caption',
  '| c |',
  '| 3 |',
  '',
  '#+CAPTION: the code',
  '#+BEGIN_SRC js',
  'const a = 1;',
  '#+END_SRC',
  '',
  '#+CAPTION: an example',
  '#+BEGIN_EXAMPLE',
  'raw',
  '#+END_EXAMPLE',
].join('\n');

/** Strips the markup Org wraps a row's number and caption in. */
const plainText = (markup: string): string =>
  markup
    .replace(/<[^>]*>/gu, '')
    .replace(/&amp;/gu, '&')
    .trim();

/**
 * The rows Org itself wrote into one of its two lists.
 *
 * @param kind - Which list, spelled the way Org's own `<div>` is.
 * @returns The rows, as text, in document order.
 */
const orgRows = (kind: 'tables' | 'listings'): readonly string[] => {
  const document = join(work, 'doc.org');
  writeFileSync(document, DOCUMENT);
  execFileSync(
    'emacs',
    [
      '-Q',
      '--batch',
      '--eval',
      '(progn (require \'ox-html) (find-file (getenv "ORGDOWN_DOC")) (org-html-export-to-html))',
    ],
    { cwd: work, stdio: 'ignore', env: { ...process.env, ORGDOWN_DOC: document } },
  );

  const html = readFileSync(join(work, 'doc.html'), 'utf8');
  const list = new RegExp(`<div id="list-of-${kind}">.*?</div>\\s*</div>`, 'su').exec(html)?.[0] ?? '';
  return [...list.matchAll(/<li>(.*?)<\/li>/gu)].map((match) => plainText(match[1] as string));
};

/**
 * This application's row, spelled the way Org spells its own.
 *
 * The words differ on purpose — this application writes its lists in Chinese
 * while Org writes `Table`/`Listing` in every language — and the benchmark here
 * is **which** element gets which number, so only the label is translated.
 *
 * @param row - A row from {@link captionedRowText}.
 * @returns The same row as Org would print it.
 */
const asOrgPrintsIt = (row: string): string =>
  row.replace(/^表格 (\d+):/u, 'Table $1:').replace(/^代码 (\d+):/u, 'Listing $1:');

/** This application's rows for one kind, ready to compare. */
const ourRows = (kind: 'table' | 'listing'): readonly string[] =>
  captionedElements(DOCUMENT)
    .filter((element) => element.kind === kind)
    .map((element) => asOrgPrintsIt(captionedRowText(element)));

describe.skipIf(!emacs)('numbering captions the way Org numbers them', () => {
  it('agrees about the list of tables', () => {
    expect(orgRows('tables')).toEqual(['Table 1: first caption', 'Table 2: second caption']);
    expect(ourRows('table')).toEqual(orgRows('tables'));
  });

  it('agrees about the list of listings', () => {
    expect(orgRows('listings')).toEqual(['Listing 1: the code']);
    expect(ourRows('listing')).toEqual(orgRows('listings'));
  });
});
