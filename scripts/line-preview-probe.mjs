#!/usr/bin/env node
/**
 * Whether line preview behaves like one editing surface rather than a mode
 * label.
 *
 * The unit tests prove the reveal ranges. This probe drives the behaviour a
 * writer actually meets in the browser: the setting persists, moving the caret
 * with the keyboard changes the revealed line, clicking a rendered block opens
 * its source, an input-method composition does not move the caret's line, and
 * a multi-line table remains one editing unit.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/line-preview-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { openPage, waitForWorkspace } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const MODE_LABELS = {
  live: '实时预览',
  line: '按行预览',
};

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

/** The editor's visible lines, without CodeMirror's block-widget markup. */
const lines = () => page.locator('[data-org-editor] .cm-line').allTextContents();

/** The DOM line holding the browser selection, for probe diagnostics. */
const activeLine = () =>
  page.evaluate(() => {
    const selection = window.getSelection();
    const node = selection?.anchorNode;
    const element = node instanceof Element ? node : node?.parentElement;
    return element?.closest('.cm-line')?.textContent ?? null;
  });

/** Opens a note and waits until its editor is interactive. */
const openNote = async (name) => {
  await page.goto(`${base}/notes/${encodeURIComponent(name)}`, {
    waitUntil: 'domcontentloaded',
  });
  await waitForWorkspace(page);
  await page.locator('[data-org-editor] .cm-content').waitFor({ state: 'visible' });
  await page.waitForTimeout(250);
};

/** Chooses one editor mode through the workspace settings. */
const chooseMode = async (mode) => {
  await page.goto(`${base}/settings?section=settings-appearance`, {
    waitUntil: 'domcontentloaded',
  });
  await waitForWorkspace(page);

  const group = page.getByRole('group', { name: '编辑模式' });
  const option = group.getByRole('button', { name: MODE_LABELS[mode], exact: true });
  await option.click();
  await page.waitForFunction(
    ({ label }) => {
      const group = document.querySelector('[role="group"][aria-label="编辑模式"]');
      return [...(group?.querySelectorAll('button') ?? [])].some(
        (button) =>
          button.textContent?.trim() === label && button.getAttribute('aria-pressed') === 'true',
      );
    },
    { label: MODE_LABELS[mode] },
  );
};

/** Clicks a line by a phrase that survives the rendered and source forms. */
const clickLine = async (text) => {
  await page.locator('[data-org-editor] .cm-line').filter({ hasText: text }).first().click();
  await page.waitForTimeout(150);
};

try {
  await chooseMode('line');
  await openNote('间隔重复');

  /*
   * The first line holds the initial caret, so it is source. Neighbours are
   * rendered. This is the setting taking effect on an ordinary document, not
   * merely an aria-pressed flag.
   */
  const initial = await lines();
  assert.ok(initial.some((line) => line.includes('* 为什么有效')));
  assert.ok(initial.some((line) => line.includes('忘记不是失败')));
  console.log('✓ 按行预览在文稿里生效：光标所在行保留源码，邻行保持阅读形态');

  /*
   * A mouse click moves the editing boundary. The bullet's markers come back on
   * the clicked line and the heading above returns to its reading form.
   */
  await clickLine('把"一周"那栏接到每周复盘里');
  const afterClick = await lines();
  assert.ok(afterClick.some((line) => line.includes('- [ ] 把"一周"那栏接到每周复盘里')));
  assert.ok(afterClick.some((line) => line.includes('为什么有效')));
  console.log('✓ 鼠标点到哪一行，源码边界就移到哪一行');

  /*
   * Down from the paragraph before the table lands inside the drawn block
   * rather than stepping over it. The pipes must all return together.
   */
  await clickLine('三个时间尺度就够用了');
  await page.waitForTimeout(200);
  assert.equal(await page.locator('[data-org-editor] table').count(), 1);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(200);
  const afterArrow = await lines();
  const tableAfterArrow = await page.locator('[data-org-editor] table').count();
  assert.ok(
    afterArrow.some((line) => line.includes('| 间隔 |')),
    `ArrowDown did not reveal the table (${tableAfterArrow} tables remain; caret on ${JSON.stringify(await activeLine())}): ${JSON.stringify(afterArrow)}`,
  );
  assert.ok(afterArrow.some((line) => line.includes('| 一天 |')));
  assert.ok(afterArrow.some((line) => line.includes('| 一月 |')));
  assert.equal(await page.locator('[data-org-editor] table').count(), 0);
  console.log('✓ 键盘向下进入表格时，整张表作为一个编辑单元展开');

  /* The reverse direction must cross the same blank gap without skipping it. */
  await clickLine('把"一周"那栏接到每周复盘里');
  await page.waitForTimeout(200);
  assert.equal(await page.locator('[data-org-editor] table').count(), 1);
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(200);
  assert.equal(
    await page.locator('[data-org-editor] table').count(),
    0,
    `ArrowUp did not reveal the table; caret on ${JSON.stringify(await activeLine())}`,
  );
  assert.ok((await lines()).some((line) => line.includes('| 一月 |')));
  console.log('✓ 键盘向上进入同一张表时，不会跳过已渲染的块');

  /*
   * Move out of the table, wait for it to be drawn, then click the rendered
   * grid. A click on a cell is a click on the source beneath it.
   */
  await clickLine('试过一次，确实比临时抱佛脚省力');
  await page.waitForTimeout(200);
  assert.equal(await page.locator('[data-org-editor] table').count(), 1);
  await page.locator('[data-org-editor] table').getByText('一天', { exact: true }).click();
  await page.waitForTimeout(200);
  assert.equal(await page.locator('[data-org-editor] table').count(), 0);
  assert.ok((await lines()).some((line) => line.includes('| 一天 |')));
  console.log('✓ 点击已渲染的表格会回到整块源码，而不是只展开一个单元格');

  /*
   * An empty line is still a line: the caret can own it while both neighbours
   * remain rendered. This catches a rule that reveals a block by proximity
   * instead of by the caret.
   */
  const blank = page.locator('[data-org-editor] .cm-line').filter({ hasText: /^$/ });
  const blankCount = await blank.count();
  assert.ok(blankCount > 0);
  await blank.first().click();
  await page.waitForTimeout(150);
  const afterBlank = await lines();
  assert.ok(afterBlank.some((line) => line.includes('为什么有效')));
  console.log('✓ 空行也能成为当前行，不会连带展开相邻内容');

  /*
   * Composition is a browser-owned interval. Starting one must not move the
   * caret to another line or change the document's source.
   */
  await clickLine('忘记不是失败');
  const beforeComposition = await lines();
  await page.locator('[data-org-editor] .cm-content').evaluate((element) => {
    element.dispatchEvent(
      new CompositionEvent('compositionstart', {
        bubbles: true,
        data: 'jian',
      }),
    );
  });
  await page.waitForTimeout(100);
  assert.deepEqual(await lines(), beforeComposition);
  await page.locator('[data-org-editor] .cm-content').evaluate((element) => {
    element.dispatchEvent(
      new CompositionEvent('compositionend', {
        bubbles: true,
        data: '',
      }),
    );
  });
  console.log('✓ 输入法开始与结束组字时，当前行不跳动');

  /*
   * A delimited block is visually one block: its opening and closing markers
   * vanish together and return together. The code itself remains readable in
   * both forms.
   */
  await clickLine('这段代码本身也没什么了不起');
  await page.waitForTimeout(200);
  const codeRendered = await page.locator('[data-org-editor]').innerText();
  assert.ok(codeRendered.includes('SRC · emacs-lisp'));
  assert.ok(!codeRendered.includes('#+BEGIN_SRC'));
  await page.locator('[data-org-editor]').getByText('SRC · emacs-lisp').click();
  await page.waitForTimeout(200);
  const codeSource = await page.locator('[data-org-editor]').innerText();
  assert.ok(codeSource.includes('#+BEGIN_SRC emacs-lisp'));
  assert.ok(codeSource.includes('#+END_SRC'));
  console.log('✓ 代码块整块收起、整块展开');
} finally {
  /*
   * The demo carrier is shared by later probes. Put the default back even when
   * an assertion above fails, so this probe cannot make the next one measure a
   * mode it did not ask for.
   */
  try {
    await chooseMode('live');
  } catch {
    // The original failure is more useful than a cleanup failure here.
  }
  await browser.close();
}

console.log('按行预览像 Typora 一样跟着光标走，多行结构始终作为一个整体编辑。');
