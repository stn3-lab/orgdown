import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(`${base}/notes/${encodeURIComponent('间隔重复')}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: '设置别名' }).click();
  const field = page.getByLabel('别名');
  await field.waitFor({ timeout: 15000 });
  await field.fill('SR');
  await field.press('Enter');
  await page.getByRole('button', { name: '别名：SR' }).waitFor({ timeout: 15000 });
  await page.getByRole('link', { name: '时间线' }).click();
  await page.waitForTimeout(1200);
  await page.getByLabel('写点什么').click();
  await page.keyboard.insertText('[[');
  await page.waitForTimeout(800);
  const empty = await page.getByRole('list', { name: '链接到笔记' }).innerText();
  console.log('EMPTY-PICKER:', JSON.stringify(empty.slice(0, 300)));
  await page.keyboard.insertText('SR');
  await page.waitForTimeout(800);
  console.log('QUERY-PICKER:', JSON.stringify((await page.getByRole('list', { name: '链接到笔记' }).innerText()).slice(0, 300)));
} finally {
  await browser.close();
}
