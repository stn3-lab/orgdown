#!/usr/bin/env node
/**
 * The keys a text field has, in the note editor (`ADR-0220`).
 *
 * The editor was built out of CodeMirror's own pieces — the view, the theme, the
 * decorations, this application's vocabulary of keys (`Enter` continues a list,
 * `Tab` indents, `Mod+Enter` saves) — but CodeMirror's **default keymap** was
 * never installed with them. Nothing failed, because a key that is bound to
 * nothing is not an error: it simply does nothing. Measured in the packaged
 * application before the fix:
 *
 * * `PageDown` / `PageUp` did not move the caret at all;
 * * `Ctrl+End` / `Ctrl+Home` did not move it to the ends of the document;
 * * `Alt+ArrowRight` jumped a whole line instead of a word;
 * * `Alt+Backspace` deleted one character instead of the word before the caret.
 *
 * A note that has grown past one screen could therefore only be navigated with
 * the arrow keys and the mouse wheel. The probe drives each key in the
 * **packaged** application, from a caret placed deterministically (`Home`, then
 * the key under test, then a `|` to mark where the caret ended up), and fails
 * when the answer is not what a text field does.
 *
 * ```bash
 * pnpm verify   # leaves a freshly built, checked bundle in apps/desktop/dist
 * node scripts/editor-keys-probe.mjs
 * ```
 */

import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const play = createRequire(import.meta.url);
const { _electron: electron } = play(
  join(repo, 'node_modules', '.pnpm', 'playwright@1.53.0', 'node_modules', 'playwright'),
);

const workspace = join(tmpdir(), 'orgdown-editor-keys');
const notePath = join(workspace, 'notes/keys.org');
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');
const origin = 'http://127.0.0.1:4317';

/** The note every case starts from: five lines, one of them two words long. */
const BODY = ['#+TITLE: 小文件', '', '第一行', 'alpha beta gamma', '第三行', 'DDDDDDDD', ''].join('\n');

/**
 * One key, and what a text field does when it is pressed.
 *
 * `anchor` is the line the caret is put on before `keys` run; `expect` says
 * where the typed `|` has to end up, or what the body has to say afterwards.
 */
const CASES = [
  {
    what: 'PageDown 把光标带下去',
    anchor: 'alpha beta gamma',
    keys: ['Home', 'PageDown'],
    check: (line) => line.includes('DDDDDDDD|'),
  },
  {
    what: 'Cmd+ArrowDown 到文末',
    anchor: 'alpha beta gamma',
    keys: ['Home', 'Meta+ArrowDown'],
    check: (line) => line.includes('DDDDDDDD|'),
  },
  {
    what: 'Cmd+ArrowUp 到文首',
    anchor: 'alpha beta gamma',
    keys: ['Home', 'Meta+ArrowUp'],
    check: (line) => line === '|第一行',
  },
  {
    what: 'Alt+ArrowRight 按词右移',
    anchor: 'alpha beta gamma',
    keys: ['Home', 'Alt+ArrowRight'],
    check: (line) => line === 'alpha| beta gamma',
  },
  {
    what: 'Alt+Backspace 删掉光标前的词',
    anchor: 'alpha beta gamma',
    keys: ['End', 'Alt+Backspace'],
    check: (line) => line === 'alpha beta |',
  },
];

for (const { what, anchor, keys, check } of CASES) {
  /*
   * One application per case, over a workspace written for it: the previous
   * case's note is on disk with a `|` in it, and a window that is still open
   * would save its own text back over the fresh file on the way out.
   */
  rmSync(workspace, { recursive: true, force: true });
  mkdirSync(join(workspace, 'notes'), { recursive: true });
  writeFileSync(notePath, BODY);

  const application = await electron.launch({
    executablePath: app,
    args: [workspace],
    env: { ...process.env, ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-editor-keys-data') },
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

    await page.waitForTimeout(3000);
    await page.goto(`${origin}/notes/keys`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await page.locator('.cm-line').filter({ hasText: anchor }).first().click();
    for (const key of keys) {
      await page.keyboard.press(key);
      await page.waitForTimeout(120);
    }
    await page.keyboard.type('|');
    await page.keyboard.press('Meta+Enter');
    await page.waitForTimeout(1000);

    // The application's own save key still works, which is also the check that
    // the standard keymap did not take `Mod+Enter` away from it.
    const body = readFileSync(notePath, 'utf8');
    const landed = body.split('\n').find((line) => line.includes('|')) ?? '';
    if (!check(landed)) {
      throw new Error(`${what}：光标落在了 ${JSON.stringify(landed)}\n${body}`);
    }
    console.log(`${what.padEnd(28)} ✓ 落在 ${JSON.stringify(landed)}`);
  } finally {
    await application.close();
  }
}
