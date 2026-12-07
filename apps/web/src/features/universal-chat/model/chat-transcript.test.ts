import { describe, expect, it } from 'vitest';
import type { WorkspaceAnswer } from '@/features/ai-search/hooks/use-workspace-answer';
import {
  CHAT_DIRECTORY,
  NEW_CONVERSATION_NAME,
  chatFilePath,
  chatIdOfPath,
  nameForConversation,
  parseChatConversation,
  serializeChatConversation,
} from './chat-transcript';

const turn: WorkspaceAnswer = {
  title: '问：复盘怎么安排？',
  noteTitle: '复盘怎么安排？',
  question: '复盘怎么安排？',
  text: '复盘要跟日程表一起做 [1]。',
  sources: [
    {
      reference: 'orgdown://journal/abc',
      label: '复盘要跟日程表一起做',
      day: '2026-09-07',
      text: '正文',
    },
  ],
};

describe('the chat transcript file', () => {
  it('round-trips the exchange and the documents behind it', () => {
    // The sources travel with the answer: an answer without them is a claim
    // nobody can check later.
    const conversation = {
      id: 'c1',
      name: '复盘怎么安排',
      updatedAt: '2026-09-14T02:00:00.000Z',
      turns: [turn],
    };

    expect(parseChatConversation(serializeChatConversation(conversation), 'c1')).toEqual(
      conversation,
    );
  });

  it('answers with nothing for a file that is absent, corrupt or the wrong shape', () => {
    expect(parseChatConversation(null, 'c1')).toBeNull();
    expect(parseChatConversation('', 'c1')).toBeNull();
    expect(parseChatConversation('{ this is not json', 'c1')).toBeNull();
    expect(parseChatConversation('"a string"', 'c1')).toBeNull();
    expect(parseChatConversation('{"turns":"what"}', 'c1')).toBeNull();
    expect(parseChatConversation('{"version":1}', 'c1')).toBeNull();
  });

  it('drops a turn it cannot read rather than the whole conversation', () => {
    const text = JSON.stringify({
      version: 1,
      turns: [turn, { question: 'no answer here' }, null],
    });

    expect(parseChatConversation(text, 'c1')?.turns).toEqual([turn]);
  });

  it('drops a source it cannot read rather than the answer', () => {
    const text = JSON.stringify({
      version: 1,
      turns: [{ ...turn, sources: [turn.sources[0], { label: 'no text' }, 7] }],
    });

    expect(parseChatConversation(text, 'c1')?.turns[0]?.sources).toEqual([turn.sources[0]]);
  });

  it('keeps an answer whose sources were never addressable', () => {
    const text = JSON.stringify({
      version: 1,
      turns: [{ ...turn, sources: [{ label: '一段摘录', day: '', text: '正文' }] }],
    });

    expect(parseChatConversation(text, 'c1')?.turns[0]?.sources).toEqual([
      { label: '一段摘录', day: '', text: '正文' },
    ]);
  });
});

describe('a conversation is a file of its own', () => {
  it('lives under the chats directory, named by its id', () => {
    expect(chatFilePath('c1')).toBe(`${CHAT_DIRECTORY}/c1.json`);
    expect(chatIdOfPath(`${CHAT_DIRECTORY}/c1.json`)).toBe('c1');
    expect(chatIdOfPath('.orgdown/ai/chat.json')).toBeNull();
    expect(chatIdOfPath(`${CHAT_DIRECTORY}/nested/c1.json`)).toBeNull();
  });

  it('is named after the first question, because that is what a person calls it', () => {
    expect(nameForConversation([turn])).toBe('复盘怎么安排？');
    expect(nameForConversation([])).toBe(NEW_CONVERSATION_NAME);
    expect(nameForConversation([{ ...turn, question: '   ' }])).toBe(NEW_CONVERSATION_NAME);
  });

  it('keeps a long question to one line', () => {
    const long = nameForConversation([{ ...turn, question: '啊'.repeat(80) }]);

    expect(long.length).toBeLessThanOrEqual(40);
    expect(long.endsWith('…')).toBe(true);
  });

  it('reads the id from the path, not from the file', () => {
    // A file whose insides disagree with its name has been edited by hand; the
    // name is what the listing found and what the user sees.
    const text = serializeChatConversation({
      id: 'something-else',
      name: '复盘',
      updatedAt: '',
      turns: [turn],
    });

    expect(parseChatConversation(text, 'c1')?.id).toBe('c1');
  });

  it('answers with nothing for a file that is absent or corrupt', () => {
    expect(parseChatConversation(null, 'c1')).toBeNull();
    expect(parseChatConversation('not json', 'c1')).toBeNull();
    expect(parseChatConversation('[]', 'c1')).toBeNull();
  });

  it('names a conversation that has no name of its own', () => {
    const text = JSON.stringify({ version: 1, turns: [turn] });

    expect(parseChatConversation(text, 'c1')?.name).toBe('复盘怎么安排？');
  });
});
