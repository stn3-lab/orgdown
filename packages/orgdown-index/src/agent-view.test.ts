import { describe, expect, it } from 'vitest';
import { agentView, type AgentCandidateDocument } from './agent-view.ts';

/** One document, with only what the rule looks at. */
const document = (
  kind: string,
  id: string,
  title: string,
  text: string,
  day = '',
): AgentCandidateDocument => ({ kind, id, title, text, day });

const idsOf = (documents: readonly AgentCandidateDocument[]): readonly string[] =>
  documents.map((entry) => `${entry.kind}:${entry.id}`);

describe('choosing the part of a workspace an agent is shown', () => {
  it('keeps the notes when the entries alone would fill the budget', () => {
    /*
     * The defect this rule exists for (`ADR-0176`): the index was the entries
     * first and the notes after them, so a workspace with more than the limit in
     * entries sent **no note at all** — the curated layer vanished from the
     * question exactly when the workspace got big enough to need it.
     */
    const entries = Array.from({ length: 300 }, (_, index) =>
      document('journal', `e${index}`, `第 ${index} 条`, '今天的一点记录', '2026-09-14'),
    );
    const notes = [
      document('note', 'reading', 'Reading notes', '书里那句话的出处'),
      document('note', 'plan', 'Plan', '接下来做什么'),
    ];

    const view = agentView([...entries, ...notes], { limit: 10 });

    expect(view).toHaveLength(10);
    expect(idsOf(view).slice(0, 2)).toEqual(['note:reading', 'note:plan']);
  });

  it('puts what the question mentions first, and a title above a body', () => {
    const documents = [
      document('note', 'a', '甲', '完全无关'),
      document('note', 'b', '间隔重复的安排', '正文'),
      document('note', 'c', '乙', '正文里提到间隔重复'),
    ];

    const view = agentView(documents, { terms: ['间隔重复'], limit: 3 });

    // Both mention it; the one that says so in its title comes first.
    expect(idsOf(view)).toEqual(['note:b', 'note:c', 'note:a']);
  });

  it('prefers the document that holds more of the question', () => {
    const documents = [
      document('journal', 'one', '只提到复盘', '复盘', '2026-09-14'),
      document('journal', 'both', '两样都有', '复盘与安排', '2026-09-01'),
    ];

    // The newer one holds one term, the older one holds two: relevance first,
    // recency only as the tiebreak — an entry that answers the question is worth
    // more than one that merely happened later.
    const view = agentView(documents, { terms: ['复盘', '安排'], limit: 2 });

    expect(idsOf(view)).toEqual(['journal:both', 'journal:one']);
  });

  it('compares folded text, so a full-width or spaced spelling still matches', () => {
    const documents = [
      document('journal', 'spaced', '说了一半', '间隔 重复', '2026-09-14'),
      document('journal', 'other', '别的', '无关', '2026-09-15'),
    ];

    const view = agentView(documents, { terms: ['间隔重复'], limit: 2 });

    expect(idsOf(view)).toEqual(['journal:spaced', 'journal:other']);
  });

  it('falls back to the newest first when the question names nothing', () => {
    // No terms to compare: the notes still lead, and within a layer the newest
    // writing is the best guess there is.
    const entries = [
      document('journal', 'old', '旧的', 'x', '2026-08-01'),
      document('journal', 'new', '新的', 'x', '2026-09-14'),
    ];

    expect(idsOf(agentView(entries, { limit: 2 }))).toEqual(['journal:new', 'journal:old']);
  });

  it('is stable and answers nothing when the budget is nothing', () => {
    const documents = [
      document('journal', 'a', '甲', 'x', '2026-09-14'),
      document('journal', 'b', '乙', 'x', '2026-09-14'),
    ];

    // Same question, same workspace, same prompt — every time.
    expect(idsOf(agentView(documents, { limit: 5 }))).toEqual(
      idsOf(agentView(documents, { limit: 5 })),
    );
    expect(agentView(documents, { limit: 0 })).toEqual([]);
  });
});
