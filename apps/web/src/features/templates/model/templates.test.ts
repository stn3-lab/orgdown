import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import {
  deleteTemplate,
  listTemplates,
  renameTemplate,
  saveTemplate,
  templateInsertion,
} from './templates';

const daily = {
  path: '.orgdown/templates/每天.org',
  name: '每天',
  title: '今天的三件事',
  text: '* 今天 %<%Y-%m-%d>\n- [ ] ',
};

describe('listTemplates', () => {
  it('reads the templates a workspace holds, in name order', async () => {
    const storage = createMemoryStorage({
      '.orgdown/templates/每天.org': '* 今天\n- [ ] ',
      '.orgdown/templates/复盘.org': '\n* 每周复盘 %<%Y-%m-%d>\n- [ ] 三件事\n',
      '.orgdown/config.json': '{}',
      'notes/reading.org': '#+TITLE: Reading\n',
    });

    const templates = await listTemplates(storage);

    // The name is the file's own name; the title is what it is about.
    expect(templates.map((template) => [template.name, template.title])).toEqual([
      ['复盘', '每周复盘 %<%Y-%m-%d>'],
      ['每天', '今天'],
    ]);
  });

  it('answers with nothing when there is no templates directory', async () => {
    await expect(listTemplates(createMemoryStorage())).resolves.toEqual([]);
  });
});

describe('templateInsertion', () => {
  it('starts a template on a line of its own', () => {
    // A bullet pasted mid-sentence is not a bullet, and a heading would not be
    // a heading.
    const result = templateInsertion('买牛奶', 3, 3, daily, new Date(2026, 8, 14, 9, 0));

    expect(result.text).toBe('买牛奶\n* 今天 2026-09-14\n- [ ] ');
    expect(result.caret).toBe(result.text.length);
  });

  it('leaves what followed the caret on its own line', () => {
    const result = templateInsertion('买牛奶\n在下面', 4, 4, daily, new Date(2026, 8, 14));

    // The template ends where it ends, and the sentence that was already there
    // continues below it rather than on its last line.
    expect(result.text).toBe('买牛奶\n* 今天 2026-09-14\n- [ ] \n在下面');
    expect(result.caret).toBe('买牛奶\n* 今天 2026-09-14\n- [ ] '.length);
  });

  it('replaces what was selected', () => {
    const result = templateInsertion('旧的一行', 0, 4, daily, new Date(2026, 8, 14));

    expect(result.text).toBe('* 今天 2026-09-14\n- [ ] ');
  });

  it('does not leave the template file’s own newline behind', () => {
    // The file ends with one because text files do; the insertion does not, or
    // every template would leave a blank line after it.
    const stored = { ...daily, text: '* 今天 %<%Y-%m-%d>\n- [ ] \n' };

    expect(templateInsertion('', 0, 0, stored, new Date(2026, 8, 14)).text).toBe(
      '* 今天 2026-09-14\n- [ ] ',
    );
  });
});

describe('saveTemplate', () => {
  it('writes the text into the workspace, with a trailing newline', async () => {
    const storage = createMemoryStorage();

    const saved = await saveTemplate(storage, '每周复盘', '* 每周复盘\n- [ ] 三件事\n\n');

    expect(saved).toEqual({ path: '.orgdown/templates/每周复盘.org', replaced: false });
    await expect(storage.readText('.orgdown/templates/每周复盘.org')).resolves.toBe(
      '* 每周复盘\n- [ ] 三件事\n',
    );
  });

  it('says when it wrote over a template that was already there', async () => {
    const storage = createMemoryStorage({
      '.orgdown/templates/每周复盘.org': '旧的\n',
    });

    // Improving a template means writing over it, and the answer says which of
    // the two happened.
    await expect(saveTemplate(storage, '每周复盘', '新的')).resolves.toEqual({
      path: '.orgdown/templates/每周复盘.org',
      replaced: true,
    });
  });

  it('refuses a name it cannot file', async () => {
    await expect(saveTemplate(createMemoryStorage(), '   ', 'text')).resolves.toBeNull();
  });
});

describe('renaming and deleting a template', () => {
  it('moves the file, keeping the text byte for byte', async () => {
    const storage = createMemoryStorage({ '.orgdown/templates/每天.org': '* 今天\n- [ ] ' });

    const result = await renameTemplate(storage, '.orgdown/templates/每天.org', '每日');

    expect(result).toEqual({ ok: true, path: '.orgdown/templates/每日.org' });
    await expect(storage.readText('.orgdown/templates/每日.org')).resolves.toBe('* 今天\n- [ ] ');
    await expect(storage.readText('.orgdown/templates/每天.org')).resolves.toBeNull();
  });

  it('refuses to write over a template that is already there', async () => {
    // Saving over one on purpose is `saveTemplate`; a rename that quietly ate
    // another template would be a deletion nobody asked for.
    const storage = createMemoryStorage({
      '.orgdown/templates/每天.org': 'A\n',
      '.orgdown/templates/复盘.org': 'B\n',
    });

    const result = await renameTemplate(storage, '.orgdown/templates/每天.org', '复盘');

    expect(result.ok).toBe(false);
    await expect(storage.readText('.orgdown/templates/复盘.org')).resolves.toBe('B\n');
    await expect(storage.readText('.orgdown/templates/每天.org')).resolves.toBe('A\n');
  });

  it('cleans the name the way saving does, and refuses an empty one', async () => {
    const storage = createMemoryStorage({ '.orgdown/templates/每天.org': 'A\n' });

    await expect(renameTemplate(storage, '.orgdown/templates/每天.org', '  每 天  ')).resolves.toEqual({
      ok: true,
      path: '.orgdown/templates/每 天.org',
    });
    await expect(renameTemplate(storage, '.orgdown/templates/每 天.org', '   ')).resolves.toEqual({
      ok: false,
      reason: '这个名字不能当文件名，换一个。',
    });
  });

  it('says so when the template is already gone', async () => {
    const storage = createMemoryStorage({});

    const result = await renameTemplate(storage, '.orgdown/templates/没有.org', '别的');

    expect(result).toEqual({ ok: false, reason: '这个模板已经不在了，刷新一下。' });
  });

  it('deletes a template, and only a template', async () => {
    const storage = createMemoryStorage({
      '.orgdown/templates/每天.org': 'A\n',
      'notes/reading.org': '#+TITLE: Reading\n',
    });

    await expect(deleteTemplate(storage, '.orgdown/templates/每天.org')).resolves.toEqual({
      ok: true,
      path: '.orgdown/templates/每天.org',
    });
    await expect(storage.readText('.orgdown/templates/每天.org')).resolves.toBeNull();
    // A note is not a template, whatever anyone asks.
    await expect(deleteTemplate(storage, 'notes/reading.org')).resolves.toEqual({
      ok: false,
      reason: '这不是一个模板文件。',
    });
    await expect(storage.readText('notes/reading.org')).resolves.toBe('#+TITLE: Reading\n');
  });
});
