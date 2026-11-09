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

/**
 * The editor's visible lines in its one current projection (`ADR-0331`).
 * `innerText` and `:visible` ask the browser what is actually on screen, which
 * also excludes folded source lines that reserve no reading surface.
 */
const lines = () => page.locator('[data-org-editor] .cm-line:visible').allInnerTexts();

/** The drawn tables the reader can actually see. */
const visibleTables = () => page.locator('[data-org-editor] table:visible').count();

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
  await page.goto(`${base}/settings?section=settings-editing`, {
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
   * Put the caret on a heading deliberately. The initial caret belongs to the
   * document's opening line, which is blank in this fixture; the heading beside
   * it stays drawn until the pointer or the keyboard makes it the edit.
   */
  await clickLine('为什么有效');
  const initial = await lines();
  assert.ok(
    initial.some((line) => line.includes('* 为什么有效')),
    `line preview did not keep the initial line as source: ${JSON.stringify(initial)}`,
  );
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
  assert.equal(await visibleTables(), 1);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(200);
  const afterArrow = await lines();
  const tableAfterArrow = await visibleTables();
  assert.ok(
    afterArrow.some((line) => line.includes('| 间隔 |')),
    `ArrowDown did not reveal the table (${tableAfterArrow} tables remain; caret on ${JSON.stringify(await activeLine())}): ${JSON.stringify(afterArrow)}`,
  );
  assert.ok(afterArrow.some((line) => line.includes('| 一天 |')));
  assert.ok(afterArrow.some((line) => line.includes('| 一月 |')));
  assert.equal(await visibleTables(), 0);
  console.log('✓ 键盘向下进入表格时，整张表作为一个编辑单元展开');

  /* The reverse direction must cross the same blank gap without skipping it. */
  await clickLine('把"一周"那栏接到每周复盘里');
  await page.waitForTimeout(200);
  assert.equal(await visibleTables(), 1);
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(200);
  assert.equal(
    await visibleTables(),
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
  assert.equal(await visibleTables(), 1);
  await page
    .locator('[data-org-editor] table:visible')
    .getByText('一天', { exact: true })
    .click();
  await page.waitForTimeout(200);
  assert.equal(await visibleTables(), 0);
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
   * A delimited block opens as editable source by default. Its disclosure line
   * is the control that folds the whole range and brings it back.
   */
  /*
   * CodeMirror only mounts lines near the viewport. Move to the document's end
   * so the paragraph after the code block exists before asking to click it.
   */
  await page.keyboard.press('Meta+ArrowDown');
  await page.waitForTimeout(300);
  await clickLine('这段代码本身也没什么了不起');
  await page.waitForTimeout(200);
  const codeRendered = await page.locator('[data-org-editor]').innerText();
  assert.ok(
    codeRendered.includes('#+BEGIN_SRC'),
    `the block did not open as editable source: ${JSON.stringify(codeRendered.slice(-1200))}`,
  );
  const codeBlock = page.locator('.cm-org-inline-source-block').filter({
    hasText: '#+BEGIN_SRC emacs-lisp',
  }).first();
  await codeBlock.locator('[data-source-range-toggle]').click();
  await page.waitForTimeout(200);
  const codeFolded = await page.locator('[data-org-editor]').innerText();
  assert.ok(
    !codeFolded.includes('#+END_SRC'),
    `the disclosure did not fold the block: ${JSON.stringify(codeFolded.slice(-1200))}`,
  );
  await page.getByRole('button', { name: '展开 #+BEGIN_SRC emacs-lisp' }).click();
  await page.waitForTimeout(200);
  const codeExpanded = await page.locator('[data-org-editor]').innerText();
  assert.ok(codeExpanded.includes('#+BEGIN_SRC emacs-lisp'));
  assert.ok(codeExpanded.includes('#+END_SRC'));
  console.log('✓ begin/end 块默认展开，披露行可整块收起并再次展开');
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
