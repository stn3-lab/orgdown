# Taste Skill and Editor UX: Evidence Review

> Research date: 2026-11-01.
>
> Purpose: decide which parts of `taste-skill` are useful to OrgDown, which are
> written for a different kind of screen, and which real-user reports should
> constrain the editor and mobile shell. This is an evidence note, not a second
> design system.

## 1. Method and evidence levels

The review separates three kinds of statement:

* **Source fact**: the author of the source wrote it; the link and date are
  recorded.
* **Project measurement**: OrgDown's own probes measured the running product.
* **Project inference**: a decision we make from the two above. It is not
  presented as a claim about what another product does.

Community issues are useful evidence of a failure mode, not proof of how common
that failure is. A single report can establish that something is possible; it
cannot establish a percentage of users. The repository's star count is also not
treated as evidence of design quality.

## 2. What `taste-skill` says

`taste-skill` is explicitly split between **pages** that are read and **app
screens** that are worked in. OrgDown's main surfaces are app screens and a
document editor, so the page rules about hero imagery, a photography floor, a
motion floor and gallery-style section composition do not apply.

The app-screen guidance that does apply is more restrained and more useful:

* colour belongs on data, status and the one primary action, not decoration;
* KPI figures are typography, not rows of tinted cards;
* surfaces are flat, with separation coming from a rule or a tone step;
* working screens do not need a large hero heading;
* the largest object should answer the screen's first question;
* the most frequent job should be one click from that answer;
* a screen must show real content and real states, not invented proof;
* inspect a production build, not a dev server, and judge screenshots rather
  than source code;
* a UI that needs explanatory copy to be understood has not finished its job.

The skill also says that removing decorative tells is only half the work. An
empty page with good manners is still weak. That warning matters to OrgDown:
removing repeated titles and explanatory captions must leave the content,
controls and hierarchy doing the work.

## 3. What users report about the skill

| Source | Source fact | OrgDown inference | Confidence |
| :--- | :--- | :--- | :--- |
| [Issue #106](https://github.com/Leonxlnx/taste-skill/issues/106), `xiNeRoar`, 2026-09-03 | The agent "never 100%" follows every rule and still produces "AI slop"; the author asks for a programmatic enforcement mechanism. | A prose skill cannot be the acceptance mechanism. OrgDown needs executable probes for alignment, type, overflow and interaction. | High that the failure was reported; medium that it is universal. |
| [Issue #173](https://github.com/Leonxlnx/taste-skill/issues/173), `amazingcreationsltd`, 2026-10-25 | After asking an agent to use the design skill, the reporter still calls the generated result "terrible" and supplies screenshots. | A generic taste document cannot supply a product's own idea, information model or visual identity. Subject-specific decisions still belong to the project. | High for the report; low for general prevalence. |
| [Issue #86](https://github.com/Leonxlnx/taste-skill/issues/86), `ag-linden`, 2026-07-23 | The skill mixes framework-agnostic design intent with React/Next implementation details; the one-accent rule conflicts with semantic error/warning colours; many hard bans can make agents ignore the whole document. | Treat the skill as a set of judged defaults, not a legal code. Keep semantic colours and existing brand values. Apply only the rules that fit an app screen. | High; this is a concrete, reasoned compatibility report. |
| [Issue #179](https://github.com/Leonxlnx/taste-skill/issues/179), `chri5bot`, 2026-10-28 | `inspect.mjs` serves a local build from the current directory, so root-relative assets can 404 and screenshots can be misleading. | Automated visual findings are not evidence until the inspected build is known to be correct. Preview the production build from its own root. | High; reproduction steps and implementation detail are supplied. |
| [Discussion #178](https://github.com/Leonxlnx/taste-skill/discussions/178), `BalajiDevanathan`, 2026-10-28 | "Wasted my time and tokens"; the author says the output can look like a high-school website. The maintainer asks for more specific feedback. | A negative verdict without a reproducible defect is a warning, not a design requirement. Keep the reproducible checks and reject taste-by-authority. | Medium; useful sentiment, low diagnostic value. |

The practical conclusion is not "use less Taste Skill" or "use more". It is:
**adopt its critique questions and browser-measurement discipline; do not adopt
its page-specific bans as universal law.**

## 4. Rules adopted and rejected

### Adopted

* One visible hierarchy per screen: the content or figure that answers the
  screen's question is larger than chrome and metadata.
* One accent for interaction; semantic colours remain available for real
  status.
* Flat app surfaces, rules and tone steps before new cards and shadows.
* A working page does not repeat its destination name in a hero.
* The primary job stays close to the content it acts on.
* Every screen is checked at phone, compact, Mac and desktop widths.
* Production screenshots are judged with the thirteen app-screen critique
  questions, not only with source-level lint.

### Rejected or adapted

* **The violet/indigo ban.** OrgDown already owns indigo as its functional
  accent. The rule exists to prevent default purple gradients, not to force an
  established brand to change hue. OrgDown keeps the flat indigo and removes
  gradient/glow decoration.
* **The webfont requirement.** OrgDown must open offline and make no
  third-party request. It uses the strongest installed system faces instead of
  loading a font from a CDN.
* **The photography floor.** That is a landing-page rule. A task ledger, a
  calendar and an editor must not acquire decorative photographs to satisfy a
  page checklist.
* **The motion floor.** App screens have no entrance-animation quota. Motion is
  feedback: press, hover, focus, a menu opening, a row arriving.
* **Hard bans as a whole.** A hard ban may be correct for a generated marketing
  hero and wrong for an established product. Each rule needs a reason and a
  measurable failure mode.

## 5. Editor evidence: line preview and automatic mode switching

The desired Typora-like behaviour is not "switch the whole page between edit
and preview". It is a local reading of the line around the caret: the active
line reveals syntax, while surrounding lines remain in their reading form.

Real reports identify the main risk:

| Source | Source fact | Consequence for OrgDown |
| :--- | :--- | :--- |
| [Typora issue #1313](https://github.com/typora/typora-issues/issues/1313), `deryb`, 2018-03-14 | Entering a link automatically expands it; the expansion pushes following text and makes the caret difficult to place. | Revealing syntax must not change the line's occupied geometry enough to throw the caret or the following content out from under the reader. |
| [Logseq issue #9677](https://github.com/logseq/logseq/issues/9677), `Intrepid77`, 2023-06-16 | Document mode on mobile is confusing because blocks/paragraphs lack enough indentation and differentiation. | Mobile reading structure cannot rely on desktop whitespace. Keep paragraph and section boundaries legible at phone width. |
| [Logseq forum #35147](https://discuss.logseq.com/t/35147), `Bruno_Dery`, 2026-08-04 | Automatic inline edit/render switching makes cursor tracking difficult, especially with visual limitations; expanded links and code push following text down. | Provide stable focus treatment and avoid unnecessary vertical reflow. The caret line may reveal source, but reading should remain spatially predictable. |
| [Obsidian forum #110427](https://forum.obsidian.md/t/110427), `gigikaw888`, 2026-01-24; `chubyduck`, 2026-02-12; `DRRO`, 2026-02-14 | Mobile bottom controls create reachability, clutter, wrong-swipe and filename-coverage problems. | The phone bar must clear the last text, avoid covering document identity, and keep gesture surfaces from overlapping the reading scroll area. |
| [Obsidian forum #114049](https://forum.obsidian.md/t/114049), `dnocs`, 2026-05-08 | A horizontal scrollbar scrolls into empty space and adds visual clutter. | Horizontal overflow is a defect even when technically scrollable. The page must not grow past the viewport. |

OrgDown's decision is recorded in `ADR-0295`: the caret's line reveals its
preview/source state; it does not introduce a second page mode. The risks above
are therefore acceptance criteria for that implementation, not reasons to
rebuild it.

## 6. What this means for the title-bar question

The evidence supports removing a separate title **bar** rather than making it
narrower. It does not support removing the title:

* A title is content. It names the place or object the reader is looking at and
  gives every route the same visible starting point.
* A sticky row above that title is chrome. It repeats the name, takes height
  from every reader and separates the title from the content it introduces.
* A working page and a document therefore both keep one visible `h1`, but
  neither gets a title bar. The heading scrolls and shares the page rail.
* The document's views and actions belong beside its facts, not in a sticky band
  above its identity.
* Removing the band must not create a new decorative hole or a second offset.
  Every page title, the first editor line and the page body are accepted only
  when their rendered glyph edges are within 2px.

This is a structural decision (`ADR-0298`, `ADR-0300`, `ADR-0301`, `ADR-0303`),
not a local spacing adjustment. An outline is navigation, not document geometry:
its gutter rail and temporary open layer must not move the title, first writing
line or reading measure (`ADR-0306`).

## 7. Verification owned by OrgDown

The project does not rely on an agent's promise to follow this note. The
following probes are the compliance mechanism:

| Probe | What it proves |
| :--- | :--- |
| `scripts/page-alignment-probe.mjs` | Every route has one visible `h1`; titles are content, not sticky chrome; document titles align with the editor; page origins share one rail; a directory never enters document geometry. |
| `scripts/type-scale-probe.mjs` | Page titles compute to `24/30`; a document's compact identity stays `16/22`; every visible text pair belongs to the declared scale. |
| `scripts/document-margins-probe.mjs` | A long note keeps a transparent gutter rail, a full reading measure, a temporary directory layer that does not move the page, a material-only right margin and the same cards on phone sheets. |
| `scripts/visual-rhythm-probe.mjs` | No page scrolls sideways; phone navigation clears the final text; the first useful row or action is not buried under chrome. |
| `scripts/line-preview-probe.mjs` | The caret line reveals source without installing a second page mode. |
| `.tmp/mac-native-audit.mjs` | The packaged Mac window reproduces the same route, title, overflow and bottom-bar checks outside a browser tab. |

The probes measure rendered text edges with `Range`, not outer boxes. Structural
alignment is a layout property; visual alignment is the acceptance result.

## 8. Why the current product can still look less resolved than the prototype

The remaining gap is mostly composition, not a missing colour token:

* The prototype's material margin draws each paragraph as an **outer bordered
  group** containing its heading and inner cards. OrgDown tested that form and
  found that two nested surfaces read as a second sidebar of cards. It now uses
  a thin annotation spine on desktop and retains the named surface only in the
  phone sheet, where a heading is the only available grouping cue (`ADR-0307`).
* The prototype's rail carries a product identity and a compact report. OrgDown
  deliberately removed the brand block (`ADR-0270`), so the left plane is
  quieter and the work card carries more of the visual weight.
* Prototype content is curated and short enough to show one idea per screen.
  Demo content can be longer and denser, which makes the same spacing feel less
  editorial.
* The prototype often has one dominant object in the right margin or first
  screen. Current working pages can open with several filters, counts and
  actions of similar weight. Removing explanatory copy does not fix that by
  itself; the primary object still has to be unmistakably primary.
* The current application's reminder strip, compact navigation and utility
  actions occupy space the prototype does not always show. Their hierarchy must
  remain quieter than the document.

A layout regression also explains an earlier width problem: the document width
calculation omitted the page gutters while adding a directory and margin. The
reading column shrank to roughly 600px at 1440px even though the declared
measure was 672px. The calculation now includes both gutters; the document
probe fails if the reading column differs from its token by more than 2px.

This comparison is a design judgement, not a claim that pixel-identical output
is the goal. The prototype is evidence for hierarchy and rhythm; OrgDown must
still preserve its own navigation, local-first content and platform shell.

## 9. Limits

* The evidence does not establish how often Taste Skill succeeds or fails in
  general. The issues are existence proofs and design constraints.
* The editor reports concern Logseq and Typora, not OrgDown. They tell us what
  to test, not what our implementation currently does.
* A passing probe cannot decide whether a screen has a product-specific idea.
  That remains a human design judgement, recorded in the design documents and
  checked from screenshots.

## 10. Sources

The IDs below match `docs/research/references.md`.

* R132: `taste-skill` repository.
* R133: `taste-skill` app-screen guidance.
* R134: issue #106, rule following and enforcement.
* R135: issue #173, negative generated-design report.
* R136: issue #86, portability and hard-ban feedback.
* R137: issue #179, misleading local-build inspection.
* R138: discussion #178, negative sentiment without a reproducible defect.
* R139: Typora issue #1313, link expansion and caret displacement.
* R140: Logseq issue #9677, mobile document structure.
* R141: Logseq forum #35147, automatic edit/render switching and focus.
* R142: Obsidian forum #110427, mobile bottom navigation.
* R143: Obsidian forum #114049, horizontal overflow as visual clutter.
* R144: Typora help, outline.
* R145: Obsidian help, core Outline plugin.
* R146: Visual Studio Code user interface, Outline and minimap.
* R147: Obsidian forum, Dynamic Outline.
* R148: Obsidian forum, SlickOutline.
* R149: Anytype community, floating catalog workaround.
