# ADR-0216: A Video Is a Card or a Player

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the boundary `F-OE-006` recorded as
  "尚未实现：直接预览的常驻模式与显示模式设置（AC-OE-006.9 的全局/文档级配置）")
* **Scope**: `apps/web/src/shared/lib/settings/preview-mode.ts`,
  `shared/components/VideoEmbed.tsx`, `OrgText.tsx`,
  `features/journal-settings/JournalSettingsDialog.tsx`, the settings parser,
  `scripts/video-preview-probe.mjs`; `ADR-0095` (the card), `ADR-0044` (a
  display setting is live)

## Context

`ADR-0095` made a line that is only a video address into a **card**: the
provider's name, the address, a play control — and **nothing fetched until it is
pressed**, so opening a note does not tell a video service that it was opened.
That is the right default for a local-first workspace, and it is not the only
thing a reader wants: somebody following a tutorial wants the player there while
they read.

The feature document had both halves open (`AC-OE-006.9`: a *global or
document-level* display mode). This record takes the global half.

## Decision

### 1. One workspace setting: 视频预览 — card or 常驻

`.orgdown/config.json` gains `previewMode: 'card' | 'inline'`, beside the editor
mode, with the same shape (`shared/lib/settings/preview-mode.ts`,
`DEFAULT_PREVIEW_MODE = 'card'`). The settings dialog offers it as 卡片 / 常驻
under 视频预览, and its sentence says what the choice costs: 常驻 draws the player
as soon as a note with one is opened, and that is a request to the video site.

### 2. The setting is live, and the press is final

`VideoEmbed` opens its player when **either** the reader pressed play **or** the
workspace asked for 常驻 — so changing the setting while a note is on screen
follows through (`ADR-0044`'s rule for the editor's own mode), and a reader who
pressed play is not sent back to the card by a setting change.

### 3. The card stays the default, and the rest of the card is unchanged

No thumbnail, no title fetch, no oEmbed: 常驻 only decides **whether the frame is
there**. Everything else about the embed — the no-cookie host, the sandbox, the
permissions, the caption that says where it came from — is `ADR-0095`'s.

## Consequences

* The trade-off is the reader's and it is explicit: convenience against a
  request the moment a page opens.
* The default behaviour is byte-for-byte what shipped before (no frame, nothing
  fetched), so nothing about a workspace that never touches the setting changes.
* The mode is a workspace setting like the editor's, which is where this
  application keeps reading habits.

### Named, not hidden

* **No document-level override.** `AC-OE-006.9` mentions a per-document mode; a
  note that could turn its own previews on would need a keyword (the shape
  `ADR-0199`/`ADR-0213` use) and a precedence rule between it and the workspace's
  — a second decision, registered rather than guessed.
* **Only videos.** Link cards (`AC3`) do not exist yet, and a quotation or a table
  is not something to "preview": the setting governs the one embed this
  application draws.
* **Nothing about *when* the reader wants a still picture** (a poster frame) is
  decided: that would be a request too, and nobody has asked for it.
* **The setting does not silence the source link.** 常驻 still shows the address
  under the player, so a reader can see where a note is sending them.

## Alternatives considered

* **Make 常驻 the default.** Rejected: it turns every note with a video into a
  page that contacts a third party on open, which is the opposite of what this
  application is for (`ADR-0002`, `ADR-0036`).
* **A per-document keyword only** (`#+PREVIEW: inline`). Rejected for now: the
  common case is "I want to watch while I read", which is a mood, not a document
  property; the document half is named above.
* **A button on the card that becomes 常驻 globally.** Rejected: one click that
  silently changes a workspace-wide privacy-relevant setting is worse than one
  click that plays one video.
* **Load a poster thumbnail instead.** Rejected: a request to the provider, and
  the card's whole reason for existing is that there is none.
* **Show the player only while the card is on screen** (lazy by viewport).
  Rejected: it makes the same note behave differently depending on scrolling,
  and the reader who asked for 常驻 asked for the player.

## Compliance

* `apps/web/src/shared/lib/settings/preview-mode.test.ts` and the settings
  parser's own tests — the two modes, the card as the default, and a value the
  file cannot mean reading as the default.
* `apps/web/src/shared/components/OrgText.test.tsx` — with the workspace set to
  inline, the player is drawn **without anybody pressing play**, on the no-cookie
  host; the card's own test still asserts that the default fetches nothing
  (**ignoring the setting fails the inline test**).
* `node scripts/ui-probe.mjs scripts/video-preview-probe.mjs --seed demo` — the
  real application: an entry whose only line is a video address draws a card with
  **no iframe**; after 设置 ▸ 视频预览 is set to 常驻 and the page is reloaded, the
  player is there unpressed. **With the setting ignored the probe fails**
  (the frame never appears).
* `pnpm verify` — the whole gate, which packages and checks the application.
