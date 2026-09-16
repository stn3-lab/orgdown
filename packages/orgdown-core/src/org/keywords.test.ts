import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TODO_KEYWORDS,
  keywordForState,
  keywordNameOf,
  keywordState,
  readTodoKeywords,
  stateOfKeyword,
} from './keywords.ts';

describe('readTodoKeywords', () => {
  it('answers with Org defaults when the document declares nothing', () => {
    expect(readTodoKeywords('* TODO Write it')).toEqual(DEFAULT_TODO_KEYWORDS);
  });

  it('reads the states a document declares, split at the bar', () => {
    expect(readTodoKeywords('#+TODO: TODO DOING | DONE')).toEqual({
      open: ['TODO', 'DOING'],
      done: ['DONE'],
    });
  });

  it('reads every spelling Org accepts', () => {
    expect(readTodoKeywords('#+SEQ_TODO: TODO NEXT | DONE')).toEqual({
      open: ['TODO', 'NEXT'],
      done: ['DONE'],
    });
    expect(readTodoKeywords('#+TYP_TODO: TODO WAITING | DONE')).toEqual({
      open: ['TODO', 'WAITING'],
      done: ['DONE'],
    });
    expect(readTodoKeywords('#+todo: 待办 进行中 | 完成')).toEqual({
      open: ['待办', '进行中'],
      done: ['完成'],
    });
  });

  it('drops the fast-access keys a keyword may carry', () => {
    // `WAIT(w@/!)` declares `WAIT`; the parenthesis configures it.
    expect(readTodoKeywords('#+TODO: TODO(t) WAIT(w@/!) | DONE(d)')).toEqual({
      open: ['TODO', 'WAIT'],
      done: ['DONE'],
    });
  });

  it('takes the first declaration a document makes', () => {
    // The line is a setting: saying it twice means the same thing twice.
    expect(readTodoKeywords('#+TODO: TODO NEXT | DONE\n#+TODO: A | B')).toEqual({
      open: ['TODO', 'NEXT'],
      done: ['DONE'],
    });
  });

  it('falls back to the defaults when the declaration says nothing usable', () => {
    expect(readTodoKeywords('#+TODO:')).toEqual(DEFAULT_TODO_KEYWORDS);
    expect(readTodoKeywords('#+TODO:  |  ')).toEqual(DEFAULT_TODO_KEYWORDS);
  });
});

describe('keywordState', () => {
  const keywords = { open: ['TODO', 'DOING'], done: ['DONE'] };

  it('says which side of the bar a keyword is on', () => {
    expect(keywordState(keywords, 'DOING')).toBe('open');
    expect(keywordState(keywords, 'DONE')).toBe('done');
    expect(keywordState(keywords, 'WAITING')).toBeNull();
  });
});

describe('stateOfKeyword', () => {
  const keywords = { open: ['TODO', 'DOING', 'WAITING'], done: ['DONE'] };

  it('reads the first open keyword as to do and later ones as in progress', () => {
    expect(stateOfKeyword(keywords, 'TODO')).toBe('open');
    expect(stateOfKeyword(keywords, 'DOING')).toBe('doing');
    expect(stateOfKeyword(keywords, 'WAITING')).toBe('doing');
    expect(stateOfKeyword(keywords, 'DONE')).toBe('done');
  });

  it('has no answer for a word the document never declared', () => {
    expect(stateOfKeyword(keywords, 'NEXT')).toBeNull();
  });
});

describe('keywordForState', () => {
  const keywords = { open: ['TODO', 'DOING'], done: ['DONE'] };

  it('names the keyword each state is written as', () => {
    expect(keywordForState(keywords, 'open')).toBe('TODO');
    expect(keywordForState(keywords, 'doing')).toBe('DOING');
    expect(keywordForState(keywords, 'done')).toBe('DONE');
  });

  it('has no middle state when the document declared only two', () => {
    expect(keywordForState(DEFAULT_TODO_KEYWORDS, 'doing')).toBeNull();
  });
});

describe('keywordNameOf', () => {
  it('reads the name and not its settings', () => {
    expect(keywordNameOf('WAIT(w@/!)')).toBe('WAIT');
    expect(keywordNameOf('DONE')).toBe('DONE');
    expect(keywordNameOf('')).toBe('');
  });
});
