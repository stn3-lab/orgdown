import { describe, expect, it } from 'vitest';
import type { MenuItemConstructorOptions } from 'electron';
import { applicationMenuTemplate } from './menu.js';

/** Every item in the template, submenus included. */
const allItems = (items: readonly MenuItemConstructorOptions[]): MenuItemConstructorOptions[] =>
  items.flatMap((item) => [item, ...(item.submenu === undefined ? [] : allItems(item.submenu as readonly MenuItemConstructorOptions[]))]);

describe('the application menu', () => {
  it('has no dead item: every leaf is a role or a handler', () => {
    for (const item of allItems(applicationMenuTemplate())) {
      if (item.type === 'separator' || item.submenu !== undefined) {
        continue;
      }
      /*
       * `ADR-0241`: this is the half Electron's default menu got wrong — its
       * `Help` opened nothing at all. A leaf that neither names a standard role
       * nor carries a handler is a menu item that does nothing when pressed.
       */
      expect(
        item.role !== undefined || typeof item.click === 'function',
        `${item.label ?? '(no label)'} 既没有 role 也没有处理器`,
      ).toBe(true);
    }
  });

  it('has nothing in it that opens an empty list', () => {
    for (const item of allItems(applicationMenuTemplate())) {
      if (item.submenu === undefined) {
        continue;
      }
      const real = (item.submenu as readonly MenuItemConstructorOptions[]).filter(
        (sub) => sub.type !== 'separator',
      );
      expect(real.length, `${item.label ?? '(no label)'} 是空菜单`).toBeGreaterThan(0);
    }
  });

  it('is written in the interface’s language', () => {
    /*
     * §9: the words are the product's. Every label we write is Chinese (the
     * product's own name is the one Latin word allowed) — "Reload", "Toggle
     * Developer Tools" and the rest of Electron's defaults were the reason this
     * test exists.
     */
    for (const item of allItems(applicationMenuTemplate())) {
      const label = item.label ?? '';
      const isOurs = label === '' || label === 'OrgDown Legacy' || /[\u4e00-\u9fff]/u.test(label);
      expect(isOurs, label).toBe(true);
    }
  });

  it('names the product, not the package', () => {
    const shown = JSON.stringify(applicationMenuTemplate());
    expect(shown).toContain('OrgDown Legacy');
    expect(shown).not.toContain('@orgdown/desktop');
  });
});
