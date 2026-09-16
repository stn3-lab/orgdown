import { describe, expect, it } from 'vitest';
import { editDocumentPrompt } from './edit-document-prompt';

describe('editDocumentPrompt', () => {
  it('carries the document, its title and the instruction', () => {
    const prompt = editDocumentPrompt.build({
      title: '周报',
      document: '* 一级\n*** 三级标题\n- 列出的事项',
      instruction: '把所有三级标题提升为二级标题',
    });

    expect(prompt).toContain('标题：周报');
    expect(prompt).toContain('* 一级\n*** 三级标题\n- 列出的事项');
    expect(prompt).toContain('要求：把所有三级标题提升为二级标题');
  });

  it('asks for the whole document in a fenced block', () => {
    const prompt = editDocumentPrompt.build({ title: 't', document: 'x', instruction: 'y' });

    // The review view is built from that block, so the contract has to be in
    // the prompt rather than guessed from the answer.
    expect(prompt).toContain('``` 代码块');
    expect(prompt).toContain('返回**完整**文档');
  });

  it('says to leave everything else exactly as it is', () => {
    /*
     * Agent mode exists so that a user can say "change these three things" and
     * still recognise their document afterwards.
     */
    const prompt = editDocumentPrompt.build({ title: 't', document: 'x', instruction: 'y' });

    expect(prompt).toContain('逐字保留');
    expect(prompt).toContain('不要添加原文没有的事实');
  });
});
