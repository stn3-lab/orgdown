import { describe, expect, it } from 'vitest';
import { buildCaptionsVtt, transcriptIn } from './transcript-in';

const VOICE = 'journal/attachments/voice.webm';

describe('transcriptIn', () => {
  it('finds the words written under a recording', () => {
    const content = [`[[file:${VOICE}][voice.webm]]`, '转写：今天和团队讨论了排期。'].join('\n');

    expect(transcriptIn(content, VOICE)).toBe('今天和团队讨论了排期。');
  });

  it('reports nothing when the recording was never transcribed', () => {
    expect(transcriptIn(`[[file:${VOICE}]]`, VOICE)).toBeNull();
  });

  it('does not claim a later paragraph as the transcript', () => {
    // Text further down is the user's own; attributing it to a recording would
    // be putting words in their mouth.
    const content = [`[[file:${VOICE}]]`, '', '后来又想到一件事'].join('\n');

    expect(transcriptIn(content, VOICE)).toBeNull();
  });

  it('does not confuse one recording with another', () => {
    const content = [`[[file:${VOICE}-backup]]`, '转写：别的东西'].join('\n');

    expect(transcriptIn(content, VOICE)).toBeNull();
  });
});

describe('buildCaptionsVtt', () => {
  it('writes one cue covering the recording', () => {
    expect(buildCaptionsVtt('今天和团队讨论了排期。')).toBe(
      'WEBVTT\n\n00:00:00.000 --> 99:59:59.000\n今天和团队讨论了排期。\n',
    );
  });

  it('keeps the cue to one line and one timing', () => {
    // A newline would end the cue; `-->` would look like a second timing.
    expect(buildCaptionsVtt('第一行\n第二行 --> 第三行')).toBe(
      'WEBVTT\n\n00:00:00.000 --> 99:59:59.000\n第一行 第二行 — 第三行\n',
    );
  });
});
