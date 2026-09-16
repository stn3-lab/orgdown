import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { resolveIncludes, type IncludeReader } from './include.ts';

/*
 * The same document, read by **the real thing** (`ADR-0190`).
 *
 * Every rule in this module is a copy of a rule Org has, and a copy that drifts
 * is worse than no copy: the author writes `:lines "12-20"` in Emacs, opens the
 * file here, and gets a passage that is one line longer. So the numbers in the
 * unit tests above were not worked out from the manual — they were **measured**,
 * and this file is the measurement, kept runnable:
 *
 * ```bash
 * emacs --version          # GNU Emacs 31.1, the version measured here
 * pnpm --filter @orgdown/orgdown-core test include.org-parity
 * ```
 *
 * Emacs is not a dependency of this repository — most machines running the
 * suite do not have one, and CI should not need it — so the whole file is
 * skipped when `emacs` is not on `PATH`. What it proves when it does run is the
 * only thing that matters for a compatibility rule: that the two programs read
 * the same line as the same document.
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

/** The file every case includes, laid out so line numbers are obvious. */
const SOURCE = [
  '#+TITLE: 源文件',
  '',
  '* L1',
  'L1body',
  '** L2',
  'L2body',
  '*** L3',
  'L3body',
].join('\n');

/** One document, and the directive written in it. */
interface Case {
  /** What the case is about, for the failure message. */
  readonly name: string;
  /** The document, as written. */
  readonly document: string;
}

const CASES: readonly Case[] = [
  { name: 'the whole file', document: '#+INCLUDE: "notes/source.org"' },
  { name: ':lines "3-5"', document: '#+INCLUDE: "notes/source.org" :lines "3-5"' },
  { name: ':lines "4-"', document: '#+INCLUDE: "notes/source.org" :lines "4-"' },
  { name: ':lines "-4"', document: '#+INCLUDE: "notes/source.org" :lines "-4"' },
  { name: ':lines "4-9"', document: '#+INCLUDE: "notes/source.org" :lines "4-9"' },
  { name: ':minlevel 2', document: '#+INCLUDE: "notes/source.org" :minlevel 2' },
  {
    name: 'a subtree\'s contents',
    document: '#+INCLUDE: "notes/source.org::* L2" :only-contents t',
  },
  { name: 'under a headline', document: '* 宿主\n#+INCLUDE: "notes/source.org"' },
  {
    name: 'under a headline, :minlevel 1',
    document: '* 宿主\n#+INCLUDE: "notes/source.org" :minlevel 1',
  },
  /*
   * Org's `ind` rule: a passage keeps the **directive's own indentation** until
   * the first headline. These three are the shapes that tell the rule apart from
   * "indent every line": a whole file (whose first line is a keyword), a
   * directive written deeper, and a passage with no headline in it at all.
   */
  { name: 'a whole file, indented directive', document: '   #+INCLUDE: "notes/source.org"' },
  { name: 'a passage after a headline, indented', document: '   #+INCLUDE: "notes/source.org" :lines "4-5"' },
  { name: 'a passage whose first line is a headline', document: '  #+INCLUDE: "notes/source.org" :lines "3-5"' },
  /*
   * What a directive inside a block *is* (`ADR-0207`). Org asks whether the line
   * is a keyword, and inside these four block kinds it is not; inside a quote it
   * is. Both directions are cases, because "skip blocks" and "skip the right
   * blocks" are different rules.
   */
  {
    name: 'inside a source block',
    document: '* 宿主\n#+BEGIN_SRC org\n#+INCLUDE: "notes/source.org"\n#+END_SRC',
  },
  {
    name: 'inside an example block',
    document: '* 宿主\n#+BEGIN_EXAMPLE\n#+INCLUDE: "notes/source.org"\n#+END_EXAMPLE',
  },
  {
    name: 'inside a verse block',
    document: '* 宿主\n#+BEGIN_VERSE\n#+INCLUDE: "notes/source.org"\n#+END_VERSE',
  },
  {
    name: 'inside a quote block',
    document: '* 宿主\n#+BEGIN_QUOTE\n#+INCLUDE: "notes/source.org"\n#+END_QUOTE',
  },
];

/** The directory the cases share, cleaned up when the file is done. */
const work = mkdtempSync(join(tmpdir(), 'orgdown-include-parity-'));
mkdirSync(join(work, 'notes'), { recursive: true });
writeFileSync(join(work, 'notes/source.org'), SOURCE);
writeFileSync(
  join(work, 'expand.el'),
  [
    '(require \'ox)',
    '(let ((document (buffer-file-name)))',
    '  (with-temp-buffer',
    '    (insert-file-contents (getenv "ORGDOWN_CASE"))',
    '    (org-mode)',
    '    (org-export-expand-include-keyword (list document))',
    '    (princ (buffer-string))))',
  ].join('\n'),
);

afterAll(() => {
  rmSync(work, { recursive: true, force: true });
});

/**
 * What Org made of one document.
 * @param document - The document, as written.
 * @returns The expansion.
 */
const orgExpansion = (document: string): string => {
  const file = join(work, 'case.org');
  writeFileSync(file, document);
  return execFileSync('emacs', ['--batch', '-Q', '-l', join(work, 'expand.el')], {
    cwd: work,
    encoding: 'utf8',
    env: { ...process.env, ORGDOWN_CASE: file },
  });
};

/**
 * A document reduced to what the two programs have to agree about.
 *
 * Keywords are dropped because this application deliberately keeps a note's
 * `#+TITLE:` out of a quotation (`ADR-0168`) while Org copies it, and blank
 * lines are dropped because the two trim differently. What is left — which
 * **headlines** survive, at which level, and which lines of body text — is the
 * whole of what the parameters decide.
 *
 * @param text - An expansion.
 * @returns One entry per line that carries anything.
 */
const shapeOf = (text: string): readonly string[] =>
  text
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== '' && !line.trimStart().startsWith('#+'))
    .map((line) => {
      const headline = /^(\*+)\s+(.*)$/u.exec(line);
      return headline === null
        ? `body:${line.trim()}`
        : `h${(headline[1] as string).length}:${(headline[2] as string).trim()}`;
    });

/** A reader for the one file every case includes. */
const read: IncludeReader = async (path) => (path === 'notes/source.org' ? SOURCE : null);

/**
 * A document reduced to what the two programs have to agree about, **keeping**
 * each line's leading whitespace.
 *
 * `shapeOf` trims, which is right for what parameters *select* and wrong for
 * what Org's `ind` *indents*. Here the indentation is part of the answer.
 *
 * @param text - An expansion.
 * @returns One entry per line that carries anything, with its own indent.
 */
const indentedShapeOf = (text: string): readonly string[] =>
  text
    .split('\n')
    .filter((line) => line.trim() !== '' && !line.trimStart().startsWith('#+'))
    .map((line) => `${/^[\t ]*/u.exec(line)?.[0] ?? ''}${line.trim()}`);

describe.skipIf(!emacs)('indenting an include the way Org indents it', () => {
  for (const testCase of CASES.filter((one) => one.document.trimStart() !== one.document)) {
    it(`agrees with Emacs about ${testCase.name}`, async () => {
      const ours = (await resolveIncludes(testCase.document, read)).text;
      const theirs = orgExpansion(testCase.document);

      expect(indentedShapeOf(ours)).toEqual(indentedShapeOf(theirs));
    });
  }
});

describe.skipIf(!emacs)('reading an include the way Org reads it', () => {
  for (const testCase of CASES) {
    it(`agrees with Emacs about ${testCase.name}`, async () => {
      const ours = (await resolveIncludes(testCase.document, read)).text;
      const theirs = orgExpansion(testCase.document);

      expect(shapeOf(ours)).toEqual(shapeOf(theirs));
    });
  }
});
