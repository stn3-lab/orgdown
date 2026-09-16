import { describe, expect, it } from 'vitest';
import { appendTranscript } from './append-transcript';

const VOICE = 'journal/attachments/voice.webm';
const entry = ['今天记了两件事', `[[file:${VOICE}]]`, '- 第二件'].join('\n');

describe('appendTranscript', () => {
  it('writes the transcript under the recording it belongs to', () => {
    expect(appendTranscript(entry, VOICE, '今天和团队讨论了排期。')).toBe(
      [
        '今天记了两件事',
        `[[file:${VOICE}]]`,
        '转写：今天和团队讨论了排期。',
        '- 第二件',
      ].join('\n'),
    );
  });

  it('leaves the content alone when this recording is not in it', () => {
    expect(appendTranscript(entry, 'journal/attachments/other.webm', '嗯')).toBe(entry);
  });

  it('finds a link that carries a description, which is how drops are stored', () => {
    const described = `[[file:${VOICE}][voice.webm]]`;

    expect(appendTranscript(described, VOICE, '一段话')).toBe(`${described}\n转写：一段话`);
  });

  it('does not mistake a longer path for this one', () => {
    const other = `[[file:${VOICE}-backup]]`;

    expect(appendTranscript(other, VOICE, '一段话')).toBe(other);
  });

  it('does not write the same transcript twice', () => {
    // The action can be repeated after a failure; copies are not a feature.
    const once = appendTranscript(entry, VOICE, '嗯');
    expect(appendTranscript(once, VOICE, '嗯')).toBe(once);
  });

  it('ignores an empty transcript', () => {
    expect(appendTranscript(entry, VOICE, '   ')).toBe(entry);
  });
});
