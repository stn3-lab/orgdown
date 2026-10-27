import { describe, expect, it } from 'vitest';
import { composeFromMaterialsPrompt } from './compose-from-materials-prompt';

describe('composeFromMaterialsPrompt', () => {
  it('carries the materials with the reference the deliverable must cite them by', () => {
    const prompt = composeFromMaterialsPrompt.build({
      title: '技术调研',
      document: '还没写。',
      instruction: '写成一篇 800 字的调研',
      materials: [
        {
          reference: 'orgdown://note/资料',
          label: '资料',
          text: '一份参考资料的开头。',
        },
      ],
    });

    /*
     * The citation is the whole point of the workbench: the canvas is drawn from
     * these references, so the prompt hands the agent the exact string to write —
     * and says what to do when the material is not used (`ADR-0130`).
     */
    expect(prompt).toContain('orgdown://note/资料');
    expect(prompt).toContain('没用到就不要出现它的引用');
    expect(prompt).toContain('写成一篇 800 字的调研');
    expect(prompt).toContain('技术调研');
  });

  it('says what an empty deliverable and an empty workbench are', () => {
    const prompt = composeFromMaterialsPrompt.build({
      title: '',
      document: '   ',
      instruction: '  ',
      materials: [],
    });

    // A brand-new note is the case the materials are for, so the prompt names it
    // rather than sending an empty block with no explanation.
    expect(prompt).toContain('（还是空的）');
    expect(prompt).toContain('（还没有资料）');
    expect(prompt).toContain('（还没有标题）');
    expect(prompt).toContain('（没有特别要求，把资料编排成一篇能读的东西）');
  });

  it('is a registered prompt module', () => {
    // The loader keys off the id, and the version travels with the header comment.
    expect(composeFromMaterialsPrompt.id).toBe('compose-from-materials');
    expect(composeFromMaterialsPrompt.version).toBe('1');
  });
});
