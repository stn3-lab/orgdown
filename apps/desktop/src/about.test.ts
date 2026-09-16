import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { aboutPanelOptions } from './about.js';

/**
 * The About panel says what the application is (`ADR-0242`).
 *
 * Measured on the packaged build before this round: with nothing set, macOS
 * filled the panel from `Info.plist`, whose copyright line was **`OrgDown`** —
 * the product's name under the product's name. These tests hold the three
 * places that can disagree: the panel's options, the `copyright` the packager
 * writes into `Info.plist`, and the startup path that installs the options.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const DESKTOP = join(HERE, '..');

describe('the About panel', () => {
  it('names the application, and the version the shell reports', () => {
    const options = aboutPanelOptions('OrgDown', '1.2.3');
    expect(options.applicationName).toBe('OrgDown');
    expect(options.applicationVersion).toBe('1.2.3');
  });

  it('does not answer "what is this" with the name it just said', () => {
    const options = aboutPanelOptions('OrgDown', '0.1.0');
    expect(options.copyright?.trim()).not.toBe('OrgDown');
    expect(options.copyright).toContain('MIT');
  });

  it('says what the application is, in the product’s words', () => {
    const options = aboutPanelOptions('OrgDown', '0.1.0');
    expect(options.credits).toContain('本地优先的第二大脑');
    expect(options.credits).toContain('纯文本是唯一真相');
  });

  it('agrees with the line the Finder reads out of the bundle', () => {
    const require = createRequire(import.meta.url);
    const packager = require('../electron-builder.cjs') as { copyright?: string };
    expect(packager.copyright).toBe(aboutPanelOptions('OrgDown', '0.1.0').copyright);
  });

  it('is installed on the startup path, not just declared', () => {
    /*
     * Reading the source is the weak kind of evidence, and it is here for the
     * one thing a test without Electron cannot do: the options are only worth
     * anything if startup hands them over. The same shape as the route list the
     * LAN boundary test reads (`ADR-0239`).
     */
    const main = readFileSync(join(DESKTOP, 'src', 'main.ts'), 'utf8');
    expect(main).toContain('app.setAboutPanelOptions(aboutPanelOptions(');
  });
});
