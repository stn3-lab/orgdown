import { describe, expect, it } from 'vitest';
import { extractReferences, extractTagTokens, extractTasks } from '@orgdown/orgdown-core';
import {
  buildBacklinkIndex,
  buildTagIndex,
  buildTagTree,
  buildTaskList,
  findNeighbourhood,
  findRelated,
  searchDocuments,
} from './index.ts';

/**
 * A workspace large enough to notice (`ADR-0219`).
 *
 * This is a second brain, so its files only ever accumulate: a workspace with a
 * few thousand notes is an ordinary Tuesday in a few years, not a stress test.
 * Every one of these builders is called on **every** document a page shows, so a
 * shape that is accidentally quadratic — a `find` inside a loop, a map rebuilt per
 * document — would not be a slow screen but an unusable one, and it would arrive
 * with the user's own writing rather than with a benchmark.
 *
 * The bound is deliberately loose. Measured on the machine this was written on,
 * five thousand documents cost **0–2 ms per builder** (search stops at its
 * limit; the rest are one pass each), so five seconds is not a performance
 * target — it is the line between "one pass" and "somebody put a loop inside a
 * loop", which is the failure this test exists for. A tighter number would fail
 * on a loaded machine and teach the next person to raise it.
 */
const COUNT = 5000;
const BOUND_MS = 5000;

/** One note, shaped the way the application hands documents to the index. */
const note = (index: number) => {
  const text = [
    `#+TITLE: 笔记 ${index}`,
    '',
    '* 摘要',
    `这是第 ${index} 篇。它提到 [[orgdown://note/note-${(index + 1) % COUNT}]] 与 #读书 #复盘。`,
    '* TODO 读一篇论文',
    '  DEADLINE: <2026-10-01 Thu>',
    '  正文里也有一些字：间隔重复、记忆、复习计划、读书笔记、方法论。',
  ].join('\n');
  return { id: `notes/note-${index}.org`, title: `笔记 ${index} 关于间隔重复与读书`, text };
};

const documents = Array.from({ length: COUNT }, (_, index) => note(index));

/**
 * Runs one builder and fails when it takes longer than the bound.
 *
 * @param what - What was measured, for the failure message.
 * @param run - The builder.
 * @returns Whatever the builder returned.
 */
const withinBound = <T>(what: string, run: () => T): T => {
  const started = Date.now();
  const value = run();
  const took = Date.now() - started;
  expect(took, `${what} 用了 ${took}ms（上限 ${BOUND_MS}ms）`).toBeLessThan(BOUND_MS);
  return value;
};

describe(`${COUNT} documents`, () => {
  it('searches without walking the whole workspace for every hit', () => {
    const matches = withinBound('searchDocuments', () => searchDocuments(documents, '间隔重复', 50));

    expect(matches).toHaveLength(50);
    // A real hit, not fifty empty ones: the query is in every document's body.
    expect(matches[0]?.id).toBe('notes/note-0.org');
  });

  it('builds the link, tag and task indexes in one pass each', () => {
    const links = documents.map((document) => ({
      id: document.id,
      targets: extractReferences(document.text),
    }));
    const tags = documents.map((document) => ({
      entryId: document.id,
      tags: extractTagTokens(document.text),
    }));
    const tasks = documents.map((document) => ({
      entryId: document.id,
      day: '2026-09-17',
      tasks: extractTasks(document.text),
    }));

    const backlinks = withinBound('buildBacklinkIndex', () => buildBacklinkIndex(links));
    const tagIndex = withinBound('buildTagIndex', () => buildTagIndex(tags));
    const tree = withinBound('buildTagTree', () => buildTagTree(tagIndex.tags));
    const list = withinBound('buildTaskList', () => buildTaskList(tasks));

    // Each index still says the true thing at this size: one note is pointed at
    // by its predecessor, the two tags are counted once per document, and every
    // document's task is in the list.
    // Keyed by the target as the document wrote it: note 0 points at note 1.
    expect(backlinks.backlinksFor('orgdown://note/note-1').length).toBeGreaterThanOrEqual(1);
    expect(tagIndex.size).toBe(2);
    expect(tagIndex.tags.every((tag) => tag.count === COUNT)).toBe(true);
    expect(tree.length).toBeGreaterThan(0);
    // One task per document, every one of them open (`* TODO 读一篇论文`).
    expect(list.total).toBe(COUNT);
    expect(list.open).toHaveLength(COUNT);
  });

  it('finds related material and neighbours without scanning twice per document', () => {
    const candidates = documents.map((document) => ({
      entryId: document.id,
      day: '2026-09-17',
      tags: extractTagTokens(document.text).map((tag) => tag.name),
      references: extractReferences(document.text),
      headline: document.title,
    }));
    const neighbourhood = documents.map((document) => ({
      id: document.id,
      title: document.title,
      day: '2026-09-17',
      tags: extractTagTokens(document.text).map((tag) => tag.name),
      targets: extractReferences(document.text),
      backlinks: [],
    }));

    const related = withinBound('findRelated', () => findRelated(candidates[0]!, candidates));
    const neighbours = withinBound('findNeighbourhood', () =>
      findNeighbourhood([documents[0]!.id], neighbourhood, { limit: 50 }),
    );

    expect(related.length).toBeGreaterThan(0);
    expect(neighbours.length).toBeGreaterThan(0);
  });
});
