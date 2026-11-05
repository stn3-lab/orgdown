# ADR-0309: The Shell Uses a Compact Document Identity

* **Status**: Superseded by `ADR-0313`; retained as a record of the Craft study
* **Date**: 2026-11-02
* **Deciders**: OrgDown product owner and maintainers
* **Supersedes**: The solid-plane and transparent-rail parts of `ADR-0268`,
  and the display-title/serif parts of `ADR-0266`
* **Scope**: `apps/web/src/shared/components/layouts/`,
  `apps/web/src/app/styles/index.css`,
  `apps/web/src/features/org-editor/`,
  `packages/design-tokens/src/tokens.css`, `docs/design-system.md`,
  `docs/research/craft-ui-study.md`

## Context

The document title was the largest object in OrgDown. It used a display serif
face above a separate metadata and action row, so the first screen spent most of
its hierarchy announcing the name of a document the reader had already opened.
Working pages used the same display treatment.

Direct observation of Craft showed a different hierarchy. Craft keeps the
document's identity in one compact row and lets the document's own first heading
begin the content. The shell, navigation pane and paper share a restrained
translucent material system rather than becoming a field of cards.

## Decision

### 1. A page title is identity, not display copy

The visible `h1` remains on the page and keeps the shared reading axis, but it
uses the interface face, `text-h1-m` on phones and `text-doc-title` above that.
The heading is a compact semibold title, not a display serif headline.

For a document, the title, facts and actions form one identity block. The first
document heading below the block is allowed to be the screen's largest content.

### 2. The shell has a quiet material wash

The application canvas carries one restrained blue-neutral wash, and the
navigation rail is a translucent pane on that ground. The work card remains the
paper surface. The rail is a full-height window column, the chrome is the
window's full-width drag strip, and the paper occupies the work plane. The
current measured dimensions and responsive ranges are those in `ADR-0312`. No
page may invent a second gradient, glass panel or decorative card.

On macOS Electron, native `under-window` vibrancy replaces the browser wash.
The renderer supplies measured `--app-sidebar-material-native` and
`--app-work-pane-native` values so the native underlay reaches the same
relationships as the browser material instead of becoming an opaque imitation.
The chrome and work pane each paint one layer; their common layout parent stays
transparent so the same tint is not composited twice.

### 3. The interface and documents share one type voice

Chrome, page identity, section headings and document prose use the same system
sans stack. Code remains monospace. A serif face is no longer used to distinguish
a document from its surrounding interface.

### 4. Existing OrgDown strengths remain

The caret-owned material margin, line preview and left document directory are
not replaced by Craft's content model. This ADR changes the shell and type
hierarchy only.

## Consequences

* The first viewport spends less height on the document name.
* The document's own headings become the strongest content hierarchy.
* The rail and work card read as two materials in one window.
* Probes assert the destination title pair (`24/30`, then `28/34`) and the
  document identity pair (`16/22`) separately; the sans content face is the
  default reading face.
* Open-document tabs moved into the window strip in `ADR-0310`, after that
  separate layout change had its own render evidence.

## Compliance

* `PageFrame` defines the one compact title class used by page identities and
  document surfaces.
* `DocumentSurface` keeps the title, facts and actions in one content block.
* `tokens.css` names the canvas wash, rail material and reading face.
* macOS vibrancy has separate native compensation tokens, and
  `shell-boundary-probe.mjs` checks them on the packaged window.
* `page-alignment-probe.mjs`, `type-scale-probe.mjs` and the real screenshots at
  1440, 1180, 1024 and 390 widths verify the result.
