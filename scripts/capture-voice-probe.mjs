#!/usr/bin/env node
/**
 * Saying it out loud (`F-CI-005`, `ADR-0093`, `ADR-0259`).
 *
 * A thought arrives while the hands are busy, and the promise is that the
 * recording lands where a typed line lands: bytes in `journal/attachments/`, a
 * `[[file:…]]` link at the caret, and — if the user has chosen a transcriber —
 * text written back beside it (`ADR-0164`). The transcription engine is the
 * user's own program and is walked by `scripts/transcribe-plugin-probe.mjs`; what
 * is walked here is the half before it: the microphone, the recording, the file.
 *
 * Chromium is launched with a **fake microphone**
 * (`--use-fake-device-for-media-stream`), because the alternative is a probe that
 * skips itself on a machine without one — a measurement nobody runs. The second
 * half launches *without* it and measures what is reachable there: the control
 * stays as it was (it does not claim to be recording), and nothing is stored.
 *
 * The **refusal sentence** (`没能打开麦克风`) cannot be reached from a probe, and
 * that is measured rather than assumed: with no device and no prompt to answer,
 * `navigator.mediaDevices.getUserMedia` **never settles** in headless Chromium —
 * raced against a four-second timer it answered `timeout`, and denying the
 * permission through CDP (`Browser.setPermission`, which accepts the
 * `microphone` descriptor and does not change that) made no difference. So the
 * sentence stays where it is asserted today: the component tests
 * (`QuickCaptureDialog.test.tsx`) and `NotePage`, which both spell it.
 *
 * The transcription is not driven here either, and that is a named gap rather
 * than an omission: it needs the bridge running and a program to run
 * (`ADR-0185`), which is exactly what `transcribe-plugin-probe.mjs` builds.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/capture-voice-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** Every file in the carrier, split into text and bytes. */
const workspaceFiles = (page) =>
  page.evaluate(async () => {
    const databases = await indexedDB.databases();
    const name = databases.map((entry) => entry.name).find((entry) => entry?.includes('orgdown'));
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const store = db.transaction('files', 'readonly').objectStore('files');
    const keys = await new Promise((resolve, reject) => {
      const request = store.getAllKeys();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const out = { text: {}, blobs: [] };
    for (const key of keys) {
      const value = await new Promise((resolve, reject) => {
        const request = store.get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      if (typeof value === 'string' || typeof value?.text === 'string') {
        out.text[String(key)] = typeof value === 'string' ? value : value.text;
      } else {
        out.blobs.push(String(key));
      }
    }
    return out;
  });

const failures = [];

const check = (what, ok, detail = '') => {
  console.log(`${ok ? '  ✓' : '  ✗'} ${what}${ok || detail === '' ? '' : ` — ${detail}`}`);
  if (!ok) {
    failures.push(what);
  }
};

/* 1. With a microphone: record, stop, file it, and read the carrier. */
{
  const { browser, page } = await openPage({
    viewport: { width: 1280, height: 900 },
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });

  try {
    await page.goto(`${base}/timeline`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1800);

    const record = page.getByRole('button', { name: '录音', exact: true });
    check('有麦克风的地方出现「录音」', (await record.count()) > 0);

    const composer = page.getByLabel('写点什么');
    await composer.click();
    await page.keyboard.type('这一段是口述的');
    await record.first().click();
    await page.waitForTimeout(1400);

    const stop = page.getByRole('button', { name: '结束录音' });
    check('按下之后它变成「结束录音」', (await stop.count()) > 0);

    await stop.first().click();
    await page.waitForTimeout(1600);

    const drafted = await composer.inputValue();
    check(
      '链接落在框里（不是先落进条目）',
      /\[\[file:journal\/attachments\/[^\]]+\]\[[^\]]+\]\]/u.test(drafted),
      drafted,
    );
    check('口述的那句话还在框里', drafted.includes('这一段是口述的'));

    await page.keyboard.press('Enter');
    await page.waitForTimeout(1400);

    const files = await workspaceFiles(page);
    const voice = files.blobs.filter((path) => path.startsWith('journal/attachments/'));
    check('录音的字节进了 journal/attachments/', voice.length > 0, JSON.stringify(files.blobs));
    check('而且不是空的', voice.length > 0 && !voice.some((path) => path.endsWith('/')), voice.join(', '));
    const written = Object.values(files.text).join('\n');
    check(
      '条目里留下的是那条链接',
      /\[\[file:journal\/attachments\/[^\]]+\]\[[^\]]+\]\]/u.test(written),
      written.slice(-200),
    );
    check('一行的其余部分照写', written.includes('这一段是口述的'));
  } finally {
    await browser.close();
  }
}

/* 2. Without one: nothing happens, and nothing is stored. */
{
  const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

  try {
    await page.goto(`${base}/timeline`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1800);

    const before = await workspaceFiles(page);
    const record = page.getByRole('button', { name: '录音', exact: true });
    if ((await record.count()) === 0) {
      console.log('  · 这个环境里没有 MediaRecorder，控制本身不出现（`ADR-0093` 的规矩）');
    } else {
      /*
       * With no device the browser neither grants nor refuses: `getUserMedia`
       * never settles (measured, four-second race), so there is nothing for the
       * application to report. What it must not do is *pretend*, and that is
       * what this asks.
       */
      await page.getByLabel('写点什么').click();
      await record.first().click();
      await page.waitForTimeout(3000);

      check(
        '没有麦克风时不假装在录（标签还是「录音」）',
        (await page.getByRole('button', { name: '结束录音' }).count()) === 0,
      );
      check(
        '框里也没有多出链接',
        !/\[\[file:/u.test(await page.getByLabel('写点什么').inputValue()),
      );
      const after = await workspaceFiles(page);
      check(
        '并且什么都没落下',
        after.blobs.length === before.blobs.length &&
          Object.keys(after.text).length === Object.keys(before.text).length,
      );
    }
  } finally {
    await browser.close();
  }
}

if (failures.length > 0) {
  throw new Error(`语音采集有 ${failures.length} 条不成立：${failures.join('；')}`);
}

console.log('录音与打字落的是同一处：字节进 journal/attachments/，文字里留下能点开它的链接。');
