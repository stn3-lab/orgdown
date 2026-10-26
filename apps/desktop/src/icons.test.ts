import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

/**
 * The shell's icons are the product's mark (`ADR-0265`).
 *
 * The claim is "one mark, not two", and the way to check it without a second
 * implementation is to ask the generator itself: this runs
 * `scripts/make-tray-icons.mjs` into a temporary directory and compares its
 * bytes with what is committed. Anything that changes the icons — the mark's
 * colour, its corner, its letters, the drawing code — without re-running the
 * script fails here, by name.
 *
 * What is *not* here is the delivered application: the `.icns` the Dock reads,
 * the tray image the menu bar reads and the copyright line the About panel and
 * the Finder read are checked in the gate (`scripts/check-desktop-bundle.mjs`),
 * because those are the files on disk after packaging.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const DESKTOP = join(HERE, '..');
const ASSETS = join(DESKTOP, 'assets');
const ICONS = ['icon.png', 'tray.png', 'trayTemplate.png', 'trayTemplate@2x.png'];

const into = mkdtempSync(join(tmpdir(), 'orgdown-icons-'));
afterAll(() => {
  rmSync(into, { recursive: true, force: true });
});

const redrawn = () => {
  execFileSync(process.execPath, [join(DESKTOP, 'scripts', 'make-tray-icons.mjs'), `--into=${into}`], {
    stdio: 'pipe',
  });
  return into;
};

describe('the icons in the repository', () => {
  it('are what the generator draws from the mark, byte for byte', () => {
    const produced = redrawn();
    for (const name of ICONS) {
      const committed = readFileSync(join(ASSETS, name));
      const drawn = readFileSync(join(produced, name));
      expect(
        committed.equals(drawn),
        `${name} 和 mark 现在画出来的不一样——改过 mark 或画法之后要重跑 ` +
          '`pnpm --filter @orgdown/desktop make-icons`',
      ).toBe(true);
    }
  });

  it('are all four there, so none of them can quietly go missing', () => {
    const produced = redrawn();
    for (const name of ICONS) {
      expect(readFileSync(join(produced, name)).length).toBeGreaterThan(0);
    }
  });

  it('keep the application icon square and big enough for the packagers', () => {
    /*
     * electron-builder turns this one file into `.icns` and `.ico` and refuses
     * anything under 512; reading the size out of the PNG header is four bytes
     * and needs no decoder.
     */
    const icon = readFileSync(join(ASSETS, 'icon.png'));
    expect(icon.readUInt32BE(16)).toBe(1024);
    expect(icon.readUInt32BE(20)).toBe(1024);
  });
});
