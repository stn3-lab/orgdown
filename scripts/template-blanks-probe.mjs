#!/usr/bin/env node
/**
 * A template can ask for its blanks (`F-OE-011`, `ADR-0195`).
 *
 * The application has read Org's date codes since `ADR-0019`, and a template
 * that wants to ask a question had nothing to write: the author left a blank
 * line and the person filling it in guessed. Now `%^{question}` and
 * `%^{question|default}` are asked for, in a form, before anything is put into
 * the text.
 *
 * The probe does the whole loop in a real browser and a real workspace: writes a
 * body containing two blanks, **saves it as a template**, uses it from the
 * composer (answer one, take the other's default), and then starts a note from
 * the same template on the notes page. It reads the draft and the note itself —
 * the point is what ends up in the text, not that a dialog appeared.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/template-blanks-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** The template's name, and the two answers it will be given. */
const TEMPLATE = '会议记录';
const ANSWER = '排期';
const KEPT_DEFAULT = '我';

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  /* One entry, whose text is the template we want. */
  const composer = page.getByLabel('写点什么');
  await composer.click();
  await page.keyboard.type('* %^{主题}');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type(`记录人：%^{记录人|${KEPT_DEFAULT}}`);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1000);

  /*
   * Save it as a template through the entry's own menu — the path a user takes
   * after writing something worth keeping.
   */
  await page.getByRole('button', { name: /更多操作/ }).first().click();
  await page.getByRole('menuitem', { name: '存为模板' }).click();
  const naming = page.getByLabel('模板名称');
  await naming.waitFor({ timeout: 15000 });
  await naming.fill(TEMPLATE);
  await page.getByRole('button', { name: '存为模板' }).last().click();
  await page.waitForTimeout(1000);

  /* Use it from the composer: the questions come before the text. */
  await composer.click();
  await page.getByRole('button', { name: '模板', exact: true }).click();
  await page.getByRole('button', { name: new RegExp(TEMPLATE, 'u') }).click();

  const questions = page.getByRole('dialog', { name: '模板的空白' });
  await questions.waitFor({ timeout: 15000 });
  const asked = await questions.innerText();
  if (!asked.includes('主题') || !asked.includes('记录人')) {
    throw new Error(`表单里没有问这两件事：\n${asked}`);
  }
  // The default is what the field starts at, so "take it" is "leave it".
  if ((await page.getByLabel('记录人').inputValue()) !== KEPT_DEFAULT) {
    throw new Error('「记录人」那一栏没有带出模板里写的默认值');
  }

  await page.getByLabel('主题').fill(ANSWER);
  await page.getByRole('button', { name: '插入' }).click();
  await page.waitForTimeout(500);

  const draft = await composer.inputValue();
  if (!draft.includes(`* ${ANSWER}`) || !draft.includes(`记录人：${KEPT_DEFAULT}`)) {
    throw new Error(`输入框里的文字不是填好的模板：\n${draft}`);
  }
  if (draft.includes('%^{')) {
    throw new Error(`还有没被填掉的空白：\n${draft}`);
  }

  /* And the same template starts a note on the notes page. */
  await page.goto(`${base}/notes`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.getByLabel('新建笔记用的模板').selectOption({ label: TEMPLATE });
  await page.getByLabel('新笔记标题').fill('周会');
  await page.getByLabel('新笔记标题').press('Enter');

  const noteQuestions = page.getByRole('dialog', { name: '模板的空白' });
  await noteQuestions.waitFor({ timeout: 15000 });
  await page.getByLabel('主题').fill(ANSWER);
  await page.getByRole('button', { name: '创建' }).click();

  // The note opens; its body is the template with the answers in it.
  const body = page.locator('.cm-content');
  await body.waitFor({ timeout: 30000 });
  await page.waitForTimeout(500);
  const written = await body.innerText();
  if (!written.includes(`* ${ANSWER}`) || !written.includes(`记录人：${KEPT_DEFAULT}`)) {
    throw new Error(`新笔记的正文不是填好的模板：\n${written}`);
  }

  console.log(`表单里写着：${asked.split('\n').find((line) => line.includes('不填就用'))}`);
  console.log(`输入框里得到：${draft.split('\n').join(' / ')}`);
  console.log(`从同一个模板新建的笔记，正文是：${written.split('\n').join(' / ')}`);
} finally {
  await browser.close();
}
