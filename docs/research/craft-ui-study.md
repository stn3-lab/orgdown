# Craft UI Study

This is a first-party observation of the installed Craft macOS application on
2026-11-02. It records what the running product does, not what a marketing page
says about it. The reference capture is kept outside the repository because it
contains the account's own documents.

## Evidence

* Application: `/Applications/Craft.app`
* Window: `Getting Started 👋`, 1451 x 1034 points
* Capture: window-only PNG through the macOS window server
* Navigation: macOS Accessibility API for the window identity and geometry
* OrgDown baseline: the same note and working pages at 1440 x 900 and
  1180 x 820 in the light appearance
* OrgDown visual authority: `docs/design/prototype/`

The Craft window content measured 2902 x 2068 pixels at 2x:

| Surface | Craft box (points) |
| :--- | :--- |
| Window content | `0, 0 1451×1034` |
| Navigation rail | `0, 0 290×1034` |
| Window chrome | `290, 0 1161×52` |
| Work pane | `290, 52 865×982` |
| Paper | `290, 52 865×982` |
| Right inspector | `1155, 52 296×982` |

At 880 x 700, Craft keeps a 240px rail, a 52px chrome row, a 344px paper and a
296px inspector. At 640px the rail folds and the inspector returns. At 600px
both side columns are gone.

These measurements explain Craft's composition. They are not OrgDown's visual
target.

## What Craft Does Differently

### 1. The rail changes subject with the current function

Craft keeps one window frame and one row language. The left column can show
workspace destinations, document navigation, settings sections or other maps
without becoming a new application layout.

The useful pattern is:

* stable top-level destinations;
* one quieter contextual map for the active function;
* the current location represented once;
* URL or document context as the source of truth;
* one row grammar for every subject.

OrgDown adopts this interaction in `ADR-0313` and carries it through the
rail's contextual map and the document sidebar in `ADR-0315`.

### 2. The document has a compact identity row

Craft keeps the document name, secondary context and tools in one compact row.
The document's own headings lead the content hierarchy. This avoids spending
the first screen on a title the reader already chose.

OrgDown keeps a stronger document title because the approved Mist prototype
uses the content serif at 34px on desktop. The identity still sits on the
document's reading rail and the editor keeps OrgDown's line-level model.

### 3. The shell is layered

Craft uses a tinted window, translucent side panes and a paper-like writing
surface. Its hierarchy comes from material and depth.

OrgDown deliberately keeps the prototype's geometry and surface hierarchy:

* one translucent stage with two quiet environmental radials and a shallow
  neutral gradient;
* a translucent 176px rail that can fold without changing the width of a page;
* one work card;
* one restrained ambient shadow;
* no Craft material, Craft-sized rail or simulated window chrome inside the
  renderer.

On macOS the stage sits over native vibrancy. In dark appearance it is graphite
(`#242526`) with a `#2f3031` paper card, not the blue slate that dark values
inherited from the light palette or the near-black Craft. These are OrgDown
tokens, not an attempt to reproduce Craft's material.

### 4. Open documents share the window row

Craft puts open destinations in the window strip. OrgDown adopts the useful
part without duplicating navigation: the 46px chrome holds the OrgDown
application mark, sidebar fold, history, open-document tabs and window tools in
one row (`ADR-0319`, `ADR-0340`). The application mark is the only Home entry;
it returns to the configured application home rather than a remembered tab.
Only documents become tabs. 随记 / 文稿 / 待办, settings and future system
surfaces remain destinations in the rail or compact bar, so the same place is
not named twice. Open tabs truncate, cap their width and scroll inside the
chrome when there are many; the window itself never scrolls sideways. A working
page is named by the rail, while an open document keeps its own visible content
title.

### 5. Document context can be a window inspector

Craft gives document tools a full-height inspector outside the paper. OrgDown
does not copy that frame. It borrows the more important Craft behaviour instead:
when a document opens, the open document's outline takes over the rail's
second-level map. The right margin is then free to be one evidence surface, with
references and information visible together rather than behind a tab
(`ADR-0325`). References remain paragraph-anchored material rather than becoming
a generic inspector.

The material remains OrgDown-specific:

* it follows the caret paragraph;
* it can describe references, comments or generated material;
* it never replaces OrgDown's local plain-text document model.

### 6. The library is navigation, not content

Craft does not put its document library inside the same paper used for an open
document. The library is laid directly on the window's work plane, while the
paper is reserved for a document that can be read and edited.

OrgDown adopts that hierarchy without adopting Craft's visual material. The
exact `/notes` route uses `data-work-surface="stage"`: document rows and grid
tiles are translucent cards on the stage, and there is no rounded content card
behind them. Opening `/notes/:slug` returns to the normal content card. This
keeps the material language honest: navigation lives on the window plane, while
content gets the card.

## Comparison

| Area | Craft | OrgDown after this change | Decision |
| :--- | :--- | :--- | :--- |
| Outer frame | Wide translucent rail, tinted work plane | Translucent gradient stage, collapsible 176px transparent rail, one card | Keep OrgDown |
| Chrome | 52px, tabs share the strip | 46px single row led by the application mark, then fold, history and open-document tabs | Borrow tab location; keep OrgDown geometry |
| Rail subject | Changes with current function | Changes with current function | Borrow Craft |
| Rail identity | Workspace-specific | No identity row; the OrgDown mark lives in the chrome | Keep OrgDown identity, remove the rail duplication |
| Context rows | Same row grammar as primary rows | Same 32px row grammar; parent stays quiet | Borrow Craft |
| Document title | Compact interface-size identity | Serif 28 / 34px identity on the reading rail | Keep OrgDown |
| Writing face | Shared sans voice | Content serif; controls remain sans | Keep OrgDown |
| Open documents | Workspace/window tabs | Open-note tabs in the window row; system destinations stay in the rail | Borrow Craft |
| Document map | Context follows the open document | Open document's outline replaces the rail's 文稿 shortcuts | Borrow Craft |
| Document material | Window inspector | One card-internal evidence margin showing references and information together | Keep OrgDown material; no tab between evidence kinds |
| Notes library | On the work plane, not on paper | `/notes` cards sit directly on the stage; an open note uses the content card | Borrow hierarchy, keep OrgDown material |
| Settings sections | Rail context | Rail context, page margin fallback below `lg` | Borrow Craft |

## What To Borrow

The interaction model, not the visual material:

1. Keep the frame stable when the active function changes.
2. Extend the primary rail with the active function's own map.
3. Use the same rows, marks and selection language for that map.
4. Keep the URL as the selection source of truth.
5. Hide the page-local map while the rail supplies the same choices.
6. Leave the page-local map available when the rail folds.
7. Keep system destinations in the rail and open documents in the window row.
8. Let Home return to the last first-level destination rather than adding
   another destination.
9. Let a document sidebar change its subject without changing its frame.

## What Not To Copy

* Craft's 240/290px sidebar widths.
* The translucent Craft sidebar material and its tinted canvas wash.
* Permanent workspace-destination tabs and Craft's 52px chrome geometry.
* The compact sans document identity and single sans reading voice.
* The full-height right inspector.
* Craft's block/document content model.
* Any decorative desktop, outer window or traffic-light drawing inside the
  renderer.

## Current Result

OrgDown now has one visual frame from the Mist prototype and a navigation
grammar from Craft:

* `/tasks` adds the five task lists under 待办;
* `/notes` adds all documents and pinned documents under 文稿;
* an open document adds its outline under 文稿 in place of those shortcuts;
* `/settings` adds the canonical settings sections under 设置;
* a parent with a current child uses a quiet fill while the child owns the white
  selected pill;
* the contextual map enters with a small opacity and 4px shift;
* the page's own map remains the fallback below `lg`;
* the rail folds and unfolds from the window chrome;
* the window row holds fold, the application mark, history and only the
  open-document tabs;
* 随记 / 文稿 / 待办 stay in the rail rather than repeating as tabs;
* many open tabs scroll inside the chrome without moving the window or card;
* an open note's right margin shows 引用 and 信息 together, without a tab switch;
* the notes library is drawn directly on the stage, while an open note owns the
  content card;
* the docked chat shares the window plane and draws no divider against the card;
* the stage is translucent in both appearances, with a graphite rather than
  blue or black dark palette.

This is the intended boundary: **borrow how Craft changes the subject and
organises work, not what Craft looks like**. The visual authority remains
`docs/design/prototype/`.

## Verification

The interaction is covered by:

```bash
pnpm --filter @orgdown/web exec vitest run \
  src/widgets/app-sidebar/AppSidebar.test.tsx \
  src/app/App.test.tsx \
  src/shared/components/layouts/AppChrome.test.tsx \
  src/features/open-documents/components/DocumentTabs.test.tsx \
  src/widgets/document-margin-panel/DocumentMarginPanel.test.tsx \
  src/features/document-metadata/components/DocumentMetadataPanel.test.tsx \
  src/entities/note/api/note-repository.test.ts \
  src/features/universal-chat/components/ChatPanel.test.tsx \
  src/shared/components/layouts/CompactBar.test.tsx
```

The prototype frame and the rail's changing subject are measured in a running
browser by:

```bash
node scripts/ui-probe.mjs scripts/shell-geometry-probe.mjs --seed demo
node scripts/ui-probe.mjs scripts/document-tabs-probe.mjs --seed demo
node scripts/ui-probe.mjs scripts/document-margins-probe.mjs --seed demo
node scripts/ui-probe.mjs scripts/theme-toggle-probe.mjs --seed demo
```

Visual acceptance compares the running application with:

* `docs/design/prototype/.generated/screens/desktop/tasks-today.png`
* `docs/design/prototype/.generated/screens/desktop/docs.png`
* `docs/design/prototype/.generated/screens/desktop/doc-body.png`
* `docs/design/prototype/.generated/screens/desktop/settings-appearance.png`

The comparison is made at 1440x900, 1180x820, 1024x768 and 390x844, in light
and dark appearance.
