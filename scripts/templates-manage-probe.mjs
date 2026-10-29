#!/usr/bin/env node
/**
 * Templates can be managed where they are used (`F-OE-011`, `ADR-0204`).
 *
 * A template is an Org file under `.orgdown/templates/` (`ADR-0019`), and until
 * this round the only way to rename or remove one was to open that folder in a
 * file manager. That is true and it is not a product: the files are the user's,
 * but the list the menus offer them is this application's, and a person using it
 * from a phone or a browser has no folder to open.
 *
 * The probe does the whole loop in a real browser: keeps a passage as a template
 * (the existing action, unchanged), renames it in 设置 ▸ 模板, **checks the
 * composer's own template menu shows the new name**, deletes it, and checks the
 * menu no longer offers it. The picker is the point: a management screen that
 * disagreed with the menus would be worse than none.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/templates-manage-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const KEPT = '每日复盘';
const RENAMED = '每周复盘';

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

/** Opens 设置 ▸ 模板 and returns the row of one template, if it is there. */
const templateRow = async (name) => {
  await page.getByRole('button', { name: '设置' }).first().click();
  /* Settings shows one section at a time (`ADR-0279`), and templates live in 智能. */
  await page
    .getByRole('navigation', { name: '设置分节' })
    .getByRole('button', { name: '智能' })
    .click();
  const section = page.getByRole('region', { name: '模板' });
  await section.waitFor({ timeout: 15000 });
  return { section, row: section.getByRole('listitem').filter({ hasText: name }) };
};

/**
 * Leaves the settings screen.
 *
 * A reload rather than the dialog's close button: the button is under the modal
 * overlay's own content while the list is long, and a full page load is also a
 * stronger answer to "did the change reach the workspace" — the same reason the
 * insight-budget probe reloads.
 */
const closeSettings = async () => {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
};

/**
 * What the composer's own template menu offers (`F-OE-011`).
 *
 * The button toggles, so the probe asks twice when it has to: what is being
 * measured is which names the picker offers, not how a probe leaves a popover.
 *
 * @param name - Template name to look for.
 * @returns Whether the menu lists it.
 */
const menuOffers = async (name) => {
  const list = page.getByRole('list', { name: '模板' });
  const button = page.getByRole('button', { name: '模板', exact: true });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    await button.click();
    try {
      await list.waitFor({ timeout: 2000, state: 'visible' });
      break;
    } catch {
      await page.waitForTimeout(200);
    }
  }

  const seen = (await list.getByRole('button', { name: new RegExp(name, 'u') }).count()) > 0;
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  return seen;
};

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  /* Keep a passage as a template, the way the product already lets people. */
  const composer = page.getByLabel('写点什么');
  await composer.click();
  await page.keyboard.type('* 这周的三件事');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('- [ ] ');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: /更多操作/ }).first().click();
  await page.getByRole('menuitem', { name: '存为模板' }).click();
  const naming = page.getByLabel('模板名称');
  await naming.waitFor({ timeout: 15000 });
  await naming.fill(KEPT);
  await page.getByRole('button', { name: '存为模板' }).last().click();
  await page.waitForTimeout(1000);
  if (!(await menuOffers(KEPT))) {
    throw new Error(`存下来的「${KEPT}」没有出现在模板菜单里`);
  }
  console.log(`存为模板之后，菜单里有「${KEPT}」`);

  /* Change what it says, in the application's own editor (`ADR-0205`). */
  const { row: editing } = await templateRow(KEPT);
  await editing.waitFor({ timeout: 15000 });
  await editing.getByRole('button', { name: `编辑模板「${KEPT}」` }).click();
  const editor = page.getByLabel(`模板「${KEPT}」的正文`);
  await editor.waitFor({ timeout: 15000 });
  await editor.click();
  await page.keyboard.press('Meta+A');
  await page.keyboard.insertText('* 每周的三件事');
  await page.getByRole('button', { name: '保存模板' }).click();
  await page.waitForTimeout(800);
  await closeSettings();

  /* Use it: what lands in the composer is what the editor was holding. */
  await composer.click();
  await menuOffers(KEPT);
  await page.getByRole('list', { name: '模板' }).getByRole('button', { name: new RegExp(KEPT, 'u') }).click();
  await page.waitForTimeout(500);
  const inserted = await composer.inputValue();
  if (!inserted.includes('每周的三件事')) {
    throw new Error(`用模板之后插入的不是改过的那段：\n${inserted}`);
  }
  if (inserted.includes('这周的三件事')) {
    throw new Error(`插入的还是旧的那一段：\n${inserted}`);
  }
  await composer.fill('');
  console.log('在设置里改过正文之后，用这个模板插入的就是新的那段');

  /* Rename it in the settings, and watch the menu follow. */
  const { row } = await templateRow(KEPT);
  await row.waitFor({ timeout: 15000 });
  await row.getByRole('button', { name: `重命名模板「${KEPT}」` }).click();
  const field = page.getByLabel('模板新名字');
  await field.fill(RENAMED);
  await page.getByRole('button', { name: `保存「${KEPT}」的新名字` }).click();
  await page.waitForTimeout(800);
  await closeSettings();
  if (!(await menuOffers(RENAMED))) {
    throw new Error(`改名之后菜单里没有「${RENAMED}」`);
  }
  if (await menuOffers(KEPT)) {
    throw new Error(`改名之后菜单里还有旧名字「${KEPT}」`);
  }
  console.log(`在设置里改名之后，菜单里是「${RENAMED}」，旧名字不再出现`);

  /* Delete it, and watch the menu lose it. */
  const { row: after } = await templateRow(RENAMED);
  await after.waitFor({ timeout: 15000 });
  await after.getByRole('button', { name: `删除模板「${RENAMED}」` }).click();
  /* The confirmation says what will happen before it happens. */
  const confirm = page.getByRole('button', { name: '确认删除' });
  await confirm.waitFor({ timeout: 15000 });
  await confirm.click();
  await page.waitForTimeout(800);
  await closeSettings();
  if (await menuOffers(RENAMED)) {
    throw new Error(`删掉之后菜单里还有「${RENAMED}」`);
  }
  console.log(`删除之后菜单里不再有「${RENAMED}」`);
} finally {
  await browser.close();
}
