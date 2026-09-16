import { describe, expect, it } from 'vitest';
import {
  MAX_REVISIT_CANDIDATES,
  MAX_REVISIT_PICKS,
  revisitPrompt,
  type RevisitCandidateLine,
} from './revisit-prompt';

/** One candidate, as the rules would hand it over. */
const candidate = (index: number): RevisitCandidateLine => ({
  id: `journal:entry-${index}`,
  title: `第 ${index} 条`,
  kind: 'journal',
  day: '2026-08-01',
  ageDays: 45,
  reason: '45 天没动过，也没有任何地方指向它',
  snippet: `第 ${index} 条的开头`,
});

describe('revisitPrompt', () => {
  it('shows each candidate with why the rules picked it', () => {
    const prompt = revisitPrompt.build({
      today: '2026-09-15',
      candidates: [candidate(1), candidate(2)],
    });

    expect(prompt).toContain('今天是 2026-09-15');
    expect(prompt).toContain('id: journal:entry-1（日 · 2026-08-01 · 45 天前）');
    expect(prompt).toContain('为什么在名单上：45 天没动过，也没有任何地方指向它');
    expect(prompt).toContain('第 2 条的开头');
  });

  it('asks for ids and a reason, and nothing else', () => {
    const prompt = revisitPrompt.build({ today: '2026-09-15', candidates: [candidate(1)] });

    // The interface reads ids back and keeps only the ones it sent, so anything
    // else in the answer is something it would have to ignore.
    expect(prompt).toContain('{"picks":[{"id":"…","why":"…"}]}');
    expect(prompt).toContain('不得编造');
    expect(prompt).toContain(`最多 ${MAX_REVISIT_PICKS} 条`);
  });

  it('says the agent is judging, not repeating the rules', () => {
    /*
     * The structure cannot see content: a rule says "nothing points at this",
     * and only a reader can say whether there is anything in it. A prompt that
     * did not draw that line gets its own sentence handed back to it.
     */
    const prompt = revisitPrompt.build({ today: '2026-09-15', candidates: [candidate(1)] });

    expect(prompt).toContain('不要复述它为什么在名单上');
    expect(prompt).toContain('规则只能看见**结构**');
  });

  it('says that picking nothing is allowed', () => {
    const prompt = revisitPrompt.build({ today: '2026-09-15', candidates: [candidate(1)] });

    expect(prompt).toContain('{"picks":[]}');
    expect(prompt).toContain('宁可少给');
  });

  it('sends no more than the cap, and says how many it sent', () => {
    const many = Array.from({ length: MAX_REVISIT_CANDIDATES + 6 }, (_, index) =>
      candidate(index),
    );
    const prompt = revisitPrompt.build({ today: '2026-09-15', candidates: many });

    expect(prompt).toContain(`候选（共 ${MAX_REVISIT_CANDIDATES} 份）`);
    expect(prompt).not.toContain(`id: journal:entry-${MAX_REVISIT_CANDIDATES + 1}`);
  });

  it('asks for the number the reader set, not for the ceiling', () => {
    const prompt = revisitPrompt.build({
      today: '2026-09-15',
      candidates: [candidate(1)],
      limit: 1,
    });

    expect(prompt).toContain('最多 1 条');
    expect(prompt).not.toContain(`最多 ${MAX_REVISIT_PICKS} 条`);
  });

  it('keeps a hand-edited number inside what a shortlist may be', () => {
    const forLimit = (limit: number) =>
      revisitPrompt.build({ today: '2026-09-15', candidates: [candidate(1)], limit });

    // Zero never reaches a prompt — that kind does not ask at all (`ADR-0201`) —
    // and a number from the file is clamped rather than sent on.
    expect(forLimit(0)).toContain('最多 1 条');
    expect(forLimit(99)).toContain('最多 12 条');
  });
});
