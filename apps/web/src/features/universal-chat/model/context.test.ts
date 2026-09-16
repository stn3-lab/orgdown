import { describe, expect, it } from 'vitest';
import { chatContextOf, contextSources, pageLabelOf } from './context';

const note = { slug: 'reading', title: 'Reading notes', body: '间隔重复比死记省时间' };

describe('pageLabelOf', () => {
  it('names the place the chat is standing in', () => {
    expect(pageLabelOf('/')).toBe('时间线');
    expect(pageLabelOf('/notes')).toBe('笔记列表');
    expect(pageLabelOf('/notes/reading')).toBe('一篇笔记');
    expect(pageLabelOf('/tasks')).toBe('待办');
    expect(pageLabelOf('/insights')).toBe('统计');
    expect(pageLabelOf('/somewhere-else')).toBe('工作区');
  });
});

describe('chatContextOf', () => {
  it('names the page, and carries the document it is showing', () => {
    const items = chatContextOf({ pathname: '/notes/reading', openNote: note });

    expect(items.map((item) => item.label)).toEqual([
      '当前页面：一篇笔记',
      '这篇笔记：Reading notes',
    ]);
    // The chip says how much material it is: a number, not a reassurance.
    expect(items[1]?.size).toBe(note.body.length);
    expect(items[1]?.sources).toEqual([
      {
        reference: 'orgdown://note/reading',
        label: 'Reading notes',
        day: '',
        text: note.body,
      },
    ]);
  });

  it('sends nothing from a page that shows no document', () => {
    // The chat then answers by searching (`F-IA-003`), which is what the chips
    // have to be honest about.
    const items = chatContextOf({ pathname: '/', openNote: null });

    expect(items).toHaveLength(1);
    expect(items[0]?.sources).toEqual([]);
    expect(contextSources(items)).toEqual([]);
  });

  it('does not claim to read an empty note', () => {
    const items = chatContextOf({
      pathname: '/notes/reading',
      openNote: { ...note, body: '   ' },
    });

    expect(items).toHaveLength(1);
  });

  it('counts the characters a reader would count', () => {
    const items = chatContextOf({
      pathname: '/notes/reading',
      openNote: { ...note, body: '一二三\n四五' },
    });

    expect(items[1]?.size).toBe(5);
  });
});

describe('contextSources', () => {
  it('hands back exactly what is still attached', () => {
    const items = chatContextOf({ pathname: '/notes/reading', openNote: note });
    const withoutTheNote = items.filter((item) => item.id !== 'note:reading');

    expect(contextSources(items)).toHaveLength(1);
    expect(contextSources(withoutTheNote)).toEqual([]);
  });
});
