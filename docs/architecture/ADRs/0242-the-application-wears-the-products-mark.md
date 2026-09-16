# ADR-0242: The Application Wears the Product's Mark

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (found by reading the packaged
  application's own icon and About panel — the two faces a Mac shows before the
  window opens, and nobody had looked at either)
* **Scope**: `apps/desktop/scripts/make-tray-icons.mjs`,
  `apps/desktop/assets/*.png`, `apps/desktop/src/about.ts` (new),
  `apps/desktop/src/main.ts`, `apps/desktop/electron-builder.cjs`,
  `scripts/lib/png.mjs` (new), `scripts/check-desktop-bundle.mjs`;
  `docs/design-system.md` §10; continues `ADR-0241`, which fixed the menu bar

## Context

`ADR-0241` was about the menu bar: the first thing macOS shows about an
application, which nobody had looked at. Two more surfaces were in the same
state, and both were measured on the packaged build before anything changed.

**The icon.** `apps/desktop/scripts/make-tray-icons.mjs` drew a mark of its own:
a grey page with two lines on it (`#8a8a8e`). Every image inside
`Contents/Resources/icon.icns` — all eleven sizes, from `icp4` to `ic14` — was
that page, and the product's colour appeared nowhere:

| Surface | What it showed |
| :--- | :--- |
| `Contents/Resources/icon.icns` (Dock, Finder, About) | the grey page, `#8a8a8e` in every size |
| `docs/assets/logo/logo-app-512.svg` (design system §10) | a rounded square in `#5856D6` with "OD" in white |
| `apps/web/index.html` (favicon) | the same mark, via `apps/web/public/logo.svg` |
| Storybook's brand image | the same mark |

So the one surface a user sees *before* the application is even open was the one
surface that showed a different product. This is the `ADR-0241` complaint again,
one layer out: **the shell was presenting itself, and it did not agree with the
product it is part of.**

**The About panel.** Nothing had ever called `app.setAboutPanelOptions`, so the
panel fell back to `Info.plist` — and `electron-builder.cjs` had
`copyright: 'OrgDown'`. The panel therefore said the product's name, and then
underneath it said the product's name again, as its copyright line:

| What the panel read (measured) | |
| :--- | :--- |
| Title | `OrgDown` |
| Version | `0.1.0` |
| Copyright | **`OrgDown`** — the name, twice, and nothing about what this is |

## Decision

### 1. The icons are drawn from the mark, not beside it

`make-tray-icons.mjs` now reads `docs/assets/logo/logo-app-512.svg` — canvas,
corner radius, fill colour, the letters, their font size — and draws **that**
mark with signed distances, which is what keeps the script free of a rasteriser,
a font and a dependency:

* `icon.png` (1024) — the application: the rounded square in the mark's colour
  with the mark's white letters. electron-builder turns this one file into
  `.icns` and `.ico`.
* `tray.png` (32) — Windows and Linux show the tray image as it is, so this one
  is the mark.
* `trayTemplate.png` (16) and `@2x` (32) — macOS tints a "Template" image
  itself, so these are the letters in black with alpha. A tray glyph is *not* a
  shrunken application icon: at sixteen pixels the square is a blob and its
  outline is a hairline, so the letters carry it, drawn with their own weight.
  **Measured** — the first attempt was the mark scaled down, and at 16px the
  letters turned to mush; the second is what is committed.

Anything the SVG cannot be read for is a hard failure rather than a fallback: a
mark this script cannot read is a mark it must not guess.

### 2. The About panel says what the application is

`src/about.ts` holds the panel's options as plain data (the way `menu.ts` holds
the menu), and `main.ts` installs them beside `app.setName`:

* the name and version the shell reports;
* the licence the repository already states (`README.md`: MIT) — **not** a
  copyright holder invented here, because `LICENSE` still carries its
  `[year] [fullname]` placeholders and whose name goes there is a maintainer's
  decision;
* one line of what the product is, in the product's words: 本地优先的第二大脑 ·
  纯文本是唯一真相，索引随时可重建.

`electron-builder.cjs` carries the same copyright line, so the Finder's Get Info
and the panel cannot disagree — and `about.test.ts` holds the two together.

### 3. The gate reads the delivered file, the test asks the generator

`scripts/check-desktop-bundle.mjs` gained a fifth question: **is the face of
this application the product's mark?** It reads the built bundle and asks three
things:

* `Contents/Resources/icon.icns` — more than half of the opaque pixels in
  **every** size must be the colour the SVG states;
* `Info.plist` — the copyright line may not be the product's name;
* `assets/trayTemplate.png` and `@2x` **inside the archive** — not one pixel may
  be anything but black, because macOS tints those itself.

`icons.test.ts` does not decode anything: it runs the generator into a temporary
directory and compares its bytes with the four committed files. That is the
claim "one mark, not two" stated where it can be checked — change the mark or the
drawing without re-running the script and the bytes differ, by name.

The PNG reader is written once (`scripts/lib/png.mjs`) because the gate has to
look inside an `.icns` container and two PNGs, and a decoder is forty lines of
`zlib` plus the five filters. Like the asar reader beside it, it does one shape
and refuses the rest.

## Consequences

* **Measured after**: every size inside the delivered `icon.icns` is now the
  mark — the dominant pixel is `88,86,214` = `#5856D6`, with the letters in
  white: `icp4 16, icp5 32, icp6 64, ic07 128, ic08 256, ic09 512, ic10 1024,
  ic11 32, ic12 64, ic13 512, ic14 1024`.
* **The gate fails on the old artifact**, measured rather than assumed: run
  against the bundle built before this round it printed
  「关于面板的版权行写的就是产品名本身（OrgDown）」 and
  「应用图标不是产品的 mark：各档里属于 #5856D6 的像素只占 0%、0%、…」, and it
  passes once the application is rebuilt.
* **The drawn letters are held against the real ones.** A Chromium render of the
  same SVG (the browser the web application ships against) puts white ink at
  **2.96%** of the canvas, in a box `x 33.4–66.2%`, `y 43.8–60.9%`; the drawn
  icon has **2.83%** in `x 33.6–66.8%`, `y 43.4–60.5%`. That is the measurement
  the bold-sans proportions in the script were tuned against, and the reason
  they are allowed to be approximations at all.
* **Falsifiable, three times measured and reverted**: (a) the gate against the
  bundle from before this round; (b) changing the mark's colour in the SVG
  without redrawing the icons — the byte comparison fails, and the earlier
  version of that test reported 「expected 0 to be greater than 0.5」, which is
  how the SVG's colour was found to be the thing the icons answer to; (c)
  colourising the tray template with one changed line and repackaging — the gate
  reports 「assets/trayTemplate.png 里有 38 个不是黑的像素」. All three were
  restored and re-measured.
* The desktop suite is **89 tests, 0 failures** (81 before).

## Named, not hidden

* **The letters are drawn, not typeset.** They are the mark's letters at the
  mark's proportions (cap height, stem weight, advance and the "D"'s bowl width
  in bold-sans ratios), matched to the render above — not Inter's own outlines.
  Handing them to a font is a separate decision, and a bigger one: it would mean
  paths instead of text in the SVG, or a rasteriser that depends on the fonts of
  whoever runs it.
* **The native panel was not screenshotted.** What is verified is the options
  the shell installs, the line the Finder reads out of the bundle, and the call
  on the startup path. Reading a native macOS panel's pixels is not something
  this repository can do from a test, and it is written down here rather than
  implied.
* **macOS only for the `.icns`.** Windows and Linux receive the same `icon.png`
  through the same packager, but what lands in the `.exe` and in a Linux bundle
  was not measured here — the gap `E11` already carries.
* **The copyright holder is still a placeholder.** `LICENSE` says
  `Copyright (c) [year] [fullname]`; this record deliberately does not fill it
  in, and the About panel names the licence instead.
* **`tray-preview.png` no longer lands in `assets/`.** `--preview` writes to
  `/tmp/orgdown-icons` (or `--preview=DIR`), so a look-at file cannot be
  committed by accident.

## Alternatives considered

* **Keep the grey page glyph and fix only the About panel.** Rejected: the Dock
  icon is the surface seen most often, and "two drawings for one product" is the
  defect, not a detail of it.
* **Rasterise the SVG with Chromium** (Playwright is already installed for the
  probes). Rejected: the SVG sets its letters in
  `font-family="Inter, Arial, sans-serif"`, so the pixels would depend on the
  fonts of whoever runs the script — a committed asset that differs per machine.
* **Ship a second, hand-drawn tray glyph beside the mark.** Rejected twice: it
  is what was already there, and the tray reading "OD" is recognisably the same
  product at 32 device pixels (measured: legible) and adequate at 16.
* **Commit a pre-rendered PNG set and drop the script.** Rejected: the script is
  what keeps the icons and the mark from drifting, and `check:desktop` now reads
  the delivered file for the same reason.

## Compliance

* `apps/desktop/scripts/make-tray-icons.mjs` (the mark, the tray glyph, the PNG
  writer, `--into=DIR`), `apps/desktop/assets/{icon,tray,trayTemplate,trayTemplate@2x}.png`
  (regenerated), `apps/desktop/src/about.ts` + `about.test.ts` (five tests),
  `apps/desktop/src/icons.test.ts` (three tests), `main.ts`
  (`app.setAboutPanelOptions(…)`), `electron-builder.cjs` (`copyright`).
* `scripts/lib/png.mjs` (`pngPixels`/`icnsImages`/`pixelIs`/`shareOf`),
  `scripts/check-desktop-bundle.mjs` (the fifth question).
* `docs/design-system.md` §10 records that the shell's icons come from the mark
  and how to redraw them; `docs/architecture/module-map.md` says the same in the
  desktop shell's row.
* `pnpm verify` stays the gate, and now fails if the delivered icon is not the
  product's mark.
