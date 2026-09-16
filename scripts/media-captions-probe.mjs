#!/usr/bin/env node
/**
 * What a picture and a recording are, to a reader who cannot see them (§8).
 *
 * The design system states it as a fact about the interface:
 *
 * > Media inside an entry is a real media element, and it is named: an image
 * > carries the file name as its alternative text, a recording carries it as its
 * > accessible name, and a transcribed recording carries its transcript as a
 * > caption track — the entry's own text, offered to the player rather than a
 * > second copy of it.
 *
 * Every clause of that is checkable in a window, and the last one is the
 * interesting one: the transcript lives in the entry as a line of text, and the
 * track is a **view** of it — an in-memory WebVTT document built on the fly. A
 * wiring mistake there is invisible in a screenshot (the player looks the same)
 * and silent to a hearing reader, which is exactly the kind of failure this
 * family of probes exists for.
 *
 * So the probe writes one entry with four attachments — a picture, a recording
 * with a transcript under it, and a recording without one — and asks:
 *
 * 1. is the picture an `<img>` whose alternative text is the file name?
 * 2. is the recording a real `<audio>` whose accessible name is the file name?
 * 3. does the transcribed one carry `track[kind="captions"]`, and does the VTT
 *    behind that track actually hold the entry's words?
 * 4. does the **untranscribed** one have no track at all? (An empty track would
 *    claim a transcript that does not exist — the named exception in
 *    `AttachmentMedia`.)
 *
 * ```bash
 * pnpm verify   # leaves a freshly built, checked bundle in apps/desktop/dist
 * node scripts/media-captions-probe.mjs
 * ```
 */

import { createRequire } from 'node:module';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const play = createRequire(import.meta.url);
const { _electron: electron } = play(
  join(repo, 'node_modules', '.pnpm', 'playwright@1.53.0', 'node_modules', 'playwright'),
);
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');

/** A 1×1 PNG: real enough for the browser to draw, small enough to inline. */
const PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

/** Where the entry's own workspace lives while the probe runs. */
const workspace = join(tmpdir(), 'orgdown-media-captions');
const day = new Date();
const dayName = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;

/** The words that have to come back out of the caption track. */
const TRANSCRIPT = '这是一段转写的文字。';

rmSync(workspace, { recursive: true, force: true });
mkdirSync(join(workspace, 'journal', 'attachments'), { recursive: true });
mkdirSync(join(workspace, 'journal', String(day.getFullYear())), { recursive: true });
writeFileSync(join(workspace, 'journal', 'attachments', 'picture.png'), PIXEL_PNG);
// The bytes are not a real recording: what is under test is the element the
// application draws and what it says, not whether this Mac can decode a stub.
writeFileSync(join(workspace, 'journal', 'attachments', 'voice.m4a'), 'not really audio');
writeFileSync(join(workspace, 'journal', 'attachments', 'silent.m4a'), 'not really audio either');
writeFileSync(
  join(workspace, 'journal', String(day.getFullYear()), `${dayName}.org`),
  [
    `#+TITLE: ${dayName}`,
    '',
    `* ${dayName}`,
    '** 09:00 media-entry',
    '  :PROPERTIES:',
    '  :ID: media-entry',
    `  :CREATED: ${dayName}T01:00:00.000Z`,
    `  :UPDATED: ${dayName}T01:00:00.000Z`,
    '  :END:',
    '  一张图：',
    '  [[file:journal/attachments/picture.png]]',
    '  一段录音：',
    '  [[file:journal/attachments/voice.m4a]]',
    `  转写：${TRANSCRIPT}`,
    '  另一段录音，没有转写：',
    '  [[file:journal/attachments/silent.m4a]]',
    '',
  ].join('\n'),
);

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: { ...process.env, ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-media-captions-data') },
});

try {
  const page = await (async () => {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const found = application.windows().find((candidate) => !candidate.url().includes('capture='));
      if (found !== undefined) {
        return found;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error('the window never appeared');
  })();
  await page.waitForTimeout(4000);

  /* 1. The picture. */
  const picture = page.locator('img[alt="picture.png"]').first();
  await picture.waitFor({ timeout: 20_000 });
  console.log('图片     ✓ <img alt="picture.png">（文件名就是替代文字）');

  /* 2. The recording. */
  const voice = page.locator('audio[aria-label="voice.m4a"]').first();
  await voice.waitFor({ timeout: 20_000 });
  console.log('录音     ✓ <audio aria-label="voice.m4a">（文件名就是可访问名字）');

  /* 3. The transcript, read back out of the track's own VTT. */
  const track = voice.locator('track[kind="captions"]');
  if ((await track.count()) === 0) {
    throw new Error('有转写的录音没有 track[kind="captions"]：读屏读不到那段话，而条目里明明写着它。');
  }
  const vtt = await track.first().evaluate(async (element) => {
    const source = element.getAttribute('src') ?? '';
    const answer = await fetch(source);
    return answer.text();
  });
  if (!vtt.includes(TRANSCRIPT)) {
    throw new Error(`字幕轨里没有条目里那段话：读回的是 ${JSON.stringify(vtt.slice(0, 120))}`);
  }
  if (!vtt.startsWith('WEBVTT')) {
    throw new Error('字幕轨不是 WebVTT。');
  }
  console.log(`字幕轨   ✓ track[kind="captions"] 里读回了「${TRANSCRIPT}」`);

  /* 4. The recording nobody transcribed says so by staying silent. */
  const silent = page.locator('audio[aria-label="silent.m4a"]').first();
  await silent.waitFor({ timeout: 20_000 });
  if ((await silent.locator('track').count()) !== 0) {
    throw new Error('没有转写的录音也带着字幕轨：那是在声明一段不存在的转写。');
  }
  console.log('没转写的 ✓ 没有字幕轨（空轨会冒充一段转写）');
} finally {
  await application.close();
}
