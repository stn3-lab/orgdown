import { describe, expect, it } from 'vitest';
import {
  MAX_OLD_CANDIDATES,
  MAX_OLD_PICKS,
  oldKnowledgePrompt,
  type OldKnowledgeLine,
} from './old-knowledge-prompt';

/** One old document, as the graph would hand it over. */
const candidate = (index: number): OldKnowledgeLine => ({
  id: `note:old-${index}`,
  title: `旧文稿 ${index}`,
  day: '2025-03-04',
  ageDays: 560,
  reason: '共同标签 #工作 · 久未回顾',
  excerpt: '当年在这一步踩过坑。',
});

const SUBJECT = { title: '新的项目', excerpt: '又要做一次迁移。' };

describe('oldKnowledgePrompt', () => {
  it('shows what is being written, and the old records with their day', () => {
    const prompt = oldKnowledgePrompt.build({
      subject: SUBJECT,
      today: '2026-09-15',
      candidates: [candidate(1)],
    });

    expect(prompt).toContain('正在写的是：《新的项目》');
    expect(prompt).toContain('又要做一次迁移。');
    expect(prompt).toContain('id: note:old-1（2025-03-04 · 560 天前）');
    expect(prompt).toContain('当年在这一步踩过坑。');
  });

  it('asks for ids and the connection, and nothing else', () => {
    const prompt = oldKnowledgePrompt.build({
      subject: SUBJECT,
      today: '2026-09-15',
      candidates: [candidate(1)],
    });

    expect(prompt).toContain('{"useful":[{"id":"…","why":"…"}]}');
    expect(prompt).toContain('不得编造');
    expect(prompt).toContain(`最多 ${MAX_OLD_PICKS} 条`);
  });

  it('says the graph found the candidates, and the agent is judging them', () => {
    // The one thing this prompt must not invite: the agent handing the
    // program's own reason back as if it were a connection.
    const prompt = oldKnowledgePrompt.build({
      subject: SUBJECT,
      today: '2026-09-15',
      candidates: [candidate(1)],
    });

    expect(prompt).toContain('有共同的标签或引用');
    expect(prompt).toContain('不要复述"有共同标签"');
    expect(prompt).toContain('宁可少给');
  });

  it('says that finding nothing is allowed, and sends no more than the cap', () => {
    const many = Array.from({ length: MAX_OLD_CANDIDATES + 3 }, (_, index) => candidate(index));
    const prompt = oldKnowledgePrompt.build({
      subject: SUBJECT,
      today: '2026-09-15',
      candidates: many,
    });

    expect(prompt).toContain('{"useful":[]}');
    expect(prompt).toContain(`共 ${MAX_OLD_CANDIDATES} 条`);
    expect(prompt).not.toContain(`id: note:old-${MAX_OLD_CANDIDATES + 1}`);
  });

  it('asks for the number the reader set, not for the ceiling', () => {
    const prompt = oldKnowledgePrompt.build({
      subject: { title: '排期', excerpt: '在写排期这件事' },
      today: '2026-09-15',
      candidates: [candidate(1)],
      limit: 1,
    });

    expect(prompt).toContain('最多 1 条');
    expect(prompt).not.toContain(`最多 ${MAX_OLD_PICKS} 条`);
  });
});
