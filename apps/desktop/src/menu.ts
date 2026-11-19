/**
 * The application's own menu bar (`ADR-0241`).
 *
 * Electron installs a default menu when nobody sets one, and this application
 * had never set one — measured on the packaged build: the menu bar read
 * **`File / Edit / View / Window / Help`** in English, the application menu said
 * **`@orgdown/desktop`** (the package name) in three of its items, and `Help`
 * opened **nothing at all**.
 *
 * Three things were wrong with that, and each is a rule this repository already
 * holds elsewhere:
 *
 * * the words are the interface's (`docs/design-system.md` §9), and the tray
 *   menu beside it has been in the product's language since `ADR-0012` §7;
 * * a menu item that opens nothing is a dead affordance — the same complaint the
 *   hover, hit-target and menu-keys rounds were about;
 * * the product's name is **OrgDown**, and the shell shows it everywhere else
 *   (`apps/desktop/package.json` gains `productName`, so `app.getName()` agrees).
 *
 * The template below is plain data on purpose: `menu.test.ts` walks it without
 * starting Electron, and the rule it checks is the one above — **every leaf item
 * has a role or a handler, and every submenu has something in it**.
 */

import type { MenuItemConstructorOptions } from 'electron';

/**
 * Builds the menu bar this application wants.
 *
 * @returns The template for `Menu.buildFromTemplate`.
 */
export const applicationMenuTemplate = (): MenuItemConstructorOptions[] => [
  /*
   * The application menu is macOS's, and it is where the name shows: About,
   * Hide and Quit all name the application they act on.
   */
  {
    label: 'OrgDown Legacy',
    submenu: [
      { label: '关于 OrgDown Legacy', role: 'about' },
      { type: 'separator' },
      { label: '服务', role: 'services' },
      { type: 'separator' },
      { label: '隐藏 OrgDown Legacy', role: 'hide' },
      { label: '隐藏其他', role: 'hideOthers' },
      { label: '全部显示', role: 'unhide' },
      { type: 'separator' },
      { label: '退出 OrgDown Legacy', role: 'quit' },
    ],
  },
  {
    label: '文件',
    submenu: [{ label: '关闭窗口', role: 'close' }],
  },
  /*
   * Editing goes through the standard roles rather than the application's own
   * commands: these are the keys every text field on this platform answers to,
   * and a menu bar that disagreed with them would be a second answer to "what
   * does ⌘C do".
   */
  {
    label: '编辑',
    submenu: [
      { label: '撤销', role: 'undo' },
      { label: '重做', role: 'redo' },
      { type: 'separator' },
      { label: '剪切', role: 'cut' },
      { label: '复制', role: 'copy' },
      { label: '粘贴', role: 'paste' },
      { label: '粘贴并匹配样式', role: 'pasteAndMatchStyle' },
      { label: '删除', role: 'delete' },
      { label: '全选', role: 'selectAll' },
    ],
  },
  {
    label: '显示',
    submenu: [
      { label: '重新载入', role: 'reload' },
      { label: '强制重新载入', role: 'forceReload' },
      { label: '开发者工具', role: 'toggleDevTools' },
      { type: 'separator' },
      { label: '实际大小', role: 'resetZoom' },
      { label: '放大', role: 'zoomIn' },
      { label: '缩小', role: 'zoomOut' },
      { type: 'separator' },
      { label: '全屏', role: 'togglefullscreen' },
    ],
  },
  {
    label: '窗口',
    submenu: [
      { label: '最小化', role: 'minimize' },
      { label: '缩放', role: 'zoom' },
      { type: 'separator' },
      { label: '前置全部窗口', role: 'front' },
    ],
  },
];
