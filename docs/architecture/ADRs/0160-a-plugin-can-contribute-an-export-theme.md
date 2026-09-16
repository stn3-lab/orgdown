# ADR-0160: A Plugin Can Contribute an Export Theme, as Data

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `E9`; `F-DP-003` US5)
* **Scope**: `packages/orgdown-export` (`themes.ts`, `layout.ts`, `document.ts`,
  `document-body.ts`, `html-document.ts`), `apps/api`
  (`plugins/manifest.ts`), `apps/web`
  (`features/journal-export/model/contributed-themes.ts`,
  `features/journal-settings/JournalSettingsDialog.tsx`, `pages/{NotePage,JournalPage}.tsx`,
  `shared/api/plugin-bridge.ts`); `F-DP-003` US5, `F-OI-001`, `F-OI-002`;
  `ADR-0003` (a plugin is the user's own program), `ADR-0125` §6 (the interface
  theme cannot be done; the export theme can), `ADR-0002` (the text is the truth),
  `ADR-0161` (a sibling decision: what a plugin's *proposal* leaves in the file)

## Context

The plugin boundary has four rings (`plugin-architecture-review.md` §1), and one
of them was empty: **declarative extension** — a plugin hands over *data*, and the
host renders it. Everything a plugin could do until now was an *act*: it ran, it
answered, it asked for a file to be written (`ADR-0134`, `ADR-0140`).

`ADR-0125` §6 had already said which member of that ring is real and which is not.
US5's *software interface theme* "在现有模型下做不了" — a plugin does not run inside
this process, so nothing it says can restyle the application — and the same
paragraph named the replacement: **an export theme**, with "a declarative
contribution shape (data + host rendering)" as the thing that would be needed to
do it.

An export theme is a good first member because it is genuinely data. `layout.ts`
already describes every theme as **the same seven variables**, so "a theme" is a
palette, not a stylesheet; and an exported page is text this package writes, so
the host has everything it needs to render one.

## Decision

### 1. A theme is colours, declared in the manifest

```json
{
  "themes": [
    { "id": "sepia", "name": "旧纸",
      "colors": { "background": "#f4ecd8", "text": "#3b3226", "accent": "#8b5e34",
                  "muted": "#6f6250", "rule": "#ddd0b8", "fill": "#ece2cc", "code": "#ece2cc" } }
  ]
}
```

Seven surface colours, **hex only**, plus an optional syntax table. A plugin
hands over *values*; the export package decides what a page is. `rgb()`, `hsl()`,
gradients and CSS keywords are all refused, not normalised, for the reason the
review's fourth ring gives: a plugin that could write the stylesheet would be a
plugin writing the application's output (`ADR-0003`: a plugin asks, the
application writes).

### 2. What is not a theme is dropped, one theme at a time

`parseContributedThemes` reads the manifest's `themes` the way the registry reads
a manifest (`ADR-0143`): a theme missing a colour is not a theme, a name that is
blank is not a name, and an id that is not a slug — or that collides with a
built-in — is refused, because silently replacing the application's own `paper`
would make the application's themes unpickable. A bad entry costs its own theme
and nothing else.

### 3. The export renders it; the settings offer it; the plugin is named

* `exportLayoutStyles(layout, themes)` uses the contributed block when the layout
  asks for its id, and falls back to the default when the id is in neither list (a
  plugin that has since been removed) — an unstyled page would be a worse answer
  than somebody else's paper. Telling a user *why* their theme is gone is a row's
  question and is not built.
* The theme travels **with the call**, not with the settings: it is the plugin's
  data, and a copy in `.orgdown/config.json` would be a second answer to "what
  themes does this workspace have" (`ADR-0002`).
* The settings row lists it as `旧纸（字数统计）` — the plugin's name is part of the
  label, because this is the first thing a plugin can add without a permission,
  and a name a user cannot trace back is a name they cannot decide about.
* **Enabled plugins only** (`ADR-0065`): a row in a list is a way of being asked,
  and a theme costs nothing to withhold.
* The theme also reaches **the layout preview** and the **export preview**, so the
  sample a user judges the choice by is drawn in the theme they just chose — the
  preview is the export (`ADR-0156`).

### 4. What this does not do

The interface is not themeable by a plugin, and this record does not reopen that
(`ADR-0125` §6). Templates, views and prompts — the ring's other members — are
still open, and each needs its own shape: this one is a palette, which is the
smallest thing that could have been first.

## Consequences

* **Measured on the running application** (real browser, the real bridge, a
  workspace with `examples/word-count`'s manifest carrying the theme above, a real
  child process): the export settings' theme row reads
  `跟随系统 / 纸感 / 深色 / 书卷 / 旧纸（字数统计）`; choosing 旧纸 shows the sample in
  its colours; and exporting a note as HTML writes a page carrying
  `--bg: #f4ecd8` and `--accent: #8b5e34` with **none** of the built-in palettes
  in it.
* **The empty ring has a first member**, and the pattern is written down where the
  next one will look for it: data in the manifest, validated by the package that
  renders it, offered by the surface that owns the choice, and the plugin named
  wherever the user meets it.
* **US5's wording is now the truth**: the software interface theme is struck
  through with the reason, and the export theme is what a plugin contributes —
  the feature document, the wire format and the code say the same thing.
* **Named, not hidden**: layout *templates* (the other half of US5's export item),
  a settings row that explains a theme whose plugin is gone, per-theme fonts, and
  any interface theming.

## Alternatives considered

* **Let a plugin hand over a stylesheet.** Rejected: it is the application
  writing its own output with somebody else's hand (`ADR-0003`), and a `<style>`
  from a manifest is an injection surface for no gain — a page's look is a
  palette.
* **Store the chosen theme's colours in the settings.** Rejected: the settings
  would then hold a stale copy of a plugin's data, and an edited manifest or an
  updated plugin would keep rendering the old palette.
* **Offer themes from disabled plugins.** Rejected: what the user turned off is
  not in their menus (`ADR-0065`), and a theme is cheap to withhold.
* **Fall back to a built-in theme silently *and* rename the setting** when a
  plugin disappears. Rejected for this slice: rewriting a user's choice is worse
  than rendering something sensible, and saying why belongs on the row that shows
  the choice.

## Compliance

* `packages/orgdown-export/src/themes.test.ts` — a whole theme read; partial
  syntax colours merged over the light defaults; missing colours, CSS strings,
  colour keywords, built-in ids, blank names and non-slug ids all refused; the
  variables the stylesheet reads; a contributed theme rendering in the layout; and
  the fallback when the id is in neither list.
* `apps/web/src/features/journal-export/model/contributed-themes.test.ts` — only
  enabled plugins; the plugin's name travelling with the theme; an id taken once
  across plugins; a built-in id never taken.
* `apps/web/src/features/journal-settings/JournalSettingsDialog.test.tsx` — the
  row offers `旧纸（旧纸主题）`, choosing it is a workspace setting, and the sample
  preview is drawn in it.
* `apps/web/src/features/journal-export/model/export-document.test.ts` — the
  exported page is written in the contributed theme, and a built-in choice is
  left alone.
* Measured on the running application: the observations in Consequences,
  screenshotted (`/tmp/contributed-theme-settings.png`), with the exported HTML
  read from disk (`/tmp/contributed-theme.html`).
* `pnpm verify` — the whole gate.
