# OrgDown Visual Thesis

This is the shortest answer to "what should OrgDown look like, and why?" It is
not another component catalogue. Tokens, component states and interaction rules
remain in `docs/design-system.md` and the relevant ADRs.

## One Product

OrgDown is a local-first writing place where records become documents. The
interface should make one promise visible at a time: **the line being written
is the centre of the work, and the evidence supporting it stays beside it.**

Quiet does not mean anonymous. Hierarchy, materials and spacing must be
deliberate. It does mean the chrome yields to the work.

The loop is not a funnel. Capture needs no destination, an untouched record is
a valid state, and the machine proposes while the person accepts; nothing is
written on the strength of a suggestion alone.

## One Face

**The live line and its material margin.**

The caret line is the reading and writing locus. In line preview it reveals its
own syntax while its neighbours remain readable. When that paragraph has
material, the material margin marks the same paragraph and draws the material
beside it; when it has none, no empty column is reserved.

This relation is OrgDown's own. The material belongs to the document, inside
the work card. It is not copied from Craft's window inspector.

## One Frame

The shell is the Mist frame, lifted enough for native material to remain
visible:

* a translucent stage with two quiet environmental radials and a shallow
  neutral gradient;
* a 46px window chrome row owned by the host;
* a 176px transparent rail that can fold from the chrome;
* one work card with an 18px radius and one restrained shadow;
* open-document tabs in the same window row as the fold, application mark,
  history and window tools;
* no simulated desktop, window edge or traffic lights.

The rail opens directly with three destinations, a compact 回看 row when there
is activity, and settings at the foot. The `OrgDown` mark alone lives in the
window chrome, where it is also the application's Home control (`ADR-0340`).

The active function may extend the rail with its own contextual map. This is
one interaction adopted from Craft (`ADR-0313`): the frame stays fixed while the
rail changes subject. The map uses the same rows and selection grammar; it does
not introduce Craft's material, width or inspector. The window row and document
sidebar extend the same rule (`ADR-0319`, `ADR-0315`).

On desktop the chat is another column of the shared stage, not a second card,
and has no separating rule (`ADR-0317`). Below `lg` it becomes a full-window
sheet.

## One Page

Every route has one accessible `h1`. Working pages keep it in the accessibility
tree and let the rail or compact bar provide the visible destination; a
document keeps its own visible content title. The title, body and reading column
begin on the same rendered edge at every supported width. A document has one
right sidebar that switches between outline and references without moving that
edge. A second column exists only for a deliberate side-by-side reading or the
chat.

A document title is 28px on a phone and 34px on desktop, in the content serif.
Lists are bands, not rows of cards. Material groups follow one quiet spine. The
reading measure has a maximum; a wider window grows the margins, not the prose.

A filled control means the one primary action in the view; everything else is
quiet. The work card is the one large object with elevation.

## One Voice

Content is set in the content serif. Chrome, metadata and controls use the UI
face. Hierarchy comes from size, weight and position before colour.

The interface does not explain itself in prose. A control, empty state or error
may state a fact or consequence, but if a control needs a sentence to be
understood, redesign the control.

Motion explains arrival: content moves when it is inserted, a sheet moves when
it opens, and a contextual rail map fades in with at most 4px of travel.
Nothing loops, shimmers or scales to create importance. Reduced-motion removes
the travel.

## Acceptance

A screen is accepted from rendered evidence, not source code alone. Compare it
with this contract at `1440x900`, `1180x820`, `1024x768` and `390x844`, in light
and dark appearance.

The review asks, in order:

1. Does the frame match the contract: 46px chrome, collapsible 176px
   transparent rail, a translucent stage and one work card?
2. Does the active function extend the rail without creating a second panel?
3. Does the rail name every system destination while the window row contains
   only open documents?
4. Do title, body and reading column share one rendered origin, and does the
   document sidebar keep that origin while switching modes?
5. Does the active paragraph own its material mark, and does an empty material
   column disappear?
6. Is there one filled action and no decorative material competing with it?
7. Can a stranger use the screen without explanatory copy?

Automated probes own alignment, type scale, overflow, focus, target size,
contrast and the caret-to-material relation. They do not own aesthetic
judgement.

## Authority Order

1. This product intent and the accepted Mist direction.
2. Canonical tokens and accepted screenshots.
3. Component states and Storybook stories.
4. Design-system rules and interaction ADRs.
5. Research and external design references.

Craft is reference 5, not the visual authority.
