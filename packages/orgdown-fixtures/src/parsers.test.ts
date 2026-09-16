import { describe, expect, it } from 'vitest';
import {
  extractTasks,
  findDrawers,
  parseOrgDocument,
  readClockIntervals,
  readDocumentProperties,
  readStamps,
  readTodoKeywords,
} from '@orgdown/orgdown-core';
import { readCorpusCases } from './index.ts';

/**
 * Reads every fixture with the parsers this product uses.
 *
 * The corpus exists to be adversarial: it is hundreds of small Org fragments
 * written to pin down a piece of syntax, awkward cases included on purpose. What
 * this application needs from them is not the extension's expectations but the
 * promise underneath: **whatever Org allows, the readers survive it** — no
 * exception, and no line range that points outside the text it came from.
 *
 * A failure here is a fixture that broke a parser, and the fixture's name is in
 * the message so it can be opened.
 */

/** Every line range a parsed document reports, checked against its own text. */
const assertParseIsSound = (label: string, text: string): void => {
  const lineCount = text.split('\n').length;
  const document = parseOrgDocument(text);

  for (const heading of document.headings) {
    expect(heading.line, `${label}: heading line`).toBeGreaterThanOrEqual(0);
    expect(heading.line, `${label}: heading line`).toBeLessThan(lineCount);
    expect(heading.bodyStart, `${label}: bodyStart`).toBeGreaterThan(heading.line);
    expect(heading.contentStart, `${label}: contentStart`).toBeGreaterThanOrEqual(heading.bodyStart);
    expect(heading.contentStart, `${label}: contentStart`).toBeLessThanOrEqual(heading.subtreeEnd);
    expect(heading.bodyEnd, `${label}: bodyEnd`).toBeGreaterThanOrEqual(heading.bodyStart);
    expect(heading.subtreeEnd, `${label}: subtreeEnd`).toBeLessThanOrEqual(lineCount);
  }

  for (const drawer of findDrawers(text)) {
    expect(drawer.startLine, `${label}: drawer start`).toBeGreaterThanOrEqual(0);
    expect(drawer.startLine, `${label}: drawer start`).toBeLessThan(lineCount);
    if (drawer.endLine !== null) {
      expect(drawer.endLine, `${label}: drawer end`).toBeGreaterThan(drawer.startLine);
      expect(drawer.endLine, `${label}: drawer end`).toBeLessThan(lineCount);
    }
  }

  for (const task of extractTasks(text)) {
    expect(task.lineIndex, `${label}: task line`).toBeGreaterThanOrEqual(0);
    expect(task.lineIndex, `${label}: task line`).toBeLessThan(lineCount);
  }

  for (const stamp of readStamps(text)) {
    expect(stamp.lineIndex, `${label}: stamp line`).toBeGreaterThanOrEqual(0);
    expect(stamp.lineIndex, `${label}: stamp line`).toBeLessThan(lineCount);
  }

  for (const clock of readClockIntervals(text)) {
    expect(clock.lineIndex, `${label}: clock line`).toBeGreaterThanOrEqual(0);
    expect(clock.lineIndex, `${label}: clock line`).toBeLessThan(lineCount);
    expect(clock.minutes, `${label}: clock minutes`).toBeGreaterThanOrEqual(0);
  }

  // The remaining readers answer with values rather than ranges; the assertion
  // is that they answer at all.
  expect(readTodoKeywords(text).open.length, `${label}: keywords`).toBeGreaterThan(0);
  expect(readDocumentProperties(text).size, `${label}: properties`).toBeGreaterThanOrEqual(0);
};

describe('the corpus, read by this application\u2019s parsers', () => {
  it('parses every case as a document', async () => {
    const cases = await readCorpusCases();

    for (const entry of cases) {
      assertParseIsSound(entry.path, entry.text);
    }
  });

  it('reads a case the way a file of it would be read', async () => {
    /*
     * A case is a fragment, so it is also fed a *file*: the same text with a
     * heading over it. A parser that only survives fragments would be a parser
     * that fails on the way people actually write.
     */
    const cases = await readCorpusCases();

    for (const entry of cases) {
      const asFile = ['#+TITLE: fixture', '', '* Section', entry.text, ''].join('\n');
      assertParseIsSound(`${entry.path} under a heading`, asFile);
    }
  });
});
