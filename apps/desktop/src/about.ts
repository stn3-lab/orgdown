/**
 * What the About panel says (`ADR-0242`).
 *
 * The panel is macOS's, and the application had never filled it in, so it fell
 * back to `Info.plist` — measured on the packaged build, that meant a copyright
 * line reading **`OrgDown`**: the product's name under the product's name, and
 * no statement of what the thing is. `ADR-0241` had already fixed the two
 * neighbours of this defect (the menu bar's name and its empty `Help`); this is
 * the third surface that names the product.
 *
 * It is plain data on purpose, the way `menu.ts` is: `about.test.ts` checks it
 * without starting Electron, and so does the packaged probe, which reads the
 * same strings back out of the delivered application.
 */

import type { AboutPanelOptionsOptions } from 'electron';

/**
 * The About panel's contents.
 *
 * The copyright line names the licence the repository already states
 * (`README.md`: MIT) rather than inventing a holder: `LICENSE` still carries
 * its `[year] [fullname]` placeholders, and whose name goes there is the
 * maintainer's decision, not this file's.
 *
 * @param appName - The product's name, as the shell reports it.
 * @param appVersion - The version the shell reports, which is the workspace's.
 * @returns Options for `app.setAboutPanelOptions`.
 */
export const aboutPanelOptions = (
  appName: string,
  appVersion: string,
): AboutPanelOptionsOptions => ({
  applicationName: appName,
  applicationVersion: appVersion,
  copyright: '© OrgDown contributors · MIT',
  /*
   * What the product is, in the product's own words: the same sentence the
   * goal and `ADR-0002` are written in, and the reason the text files are the
   * only truth.
   */
  credits: '本地优先的第二大脑 · 纯文本是唯一真相，索引随时可重建',
});
