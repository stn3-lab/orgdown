# What Makes an Interface Read as Modern

Research notes, 2026-10-27. This is the evidence behind the next visual pass on
the prototype. It is not a mood board; every claim below comes from either a
live token probe or a measured screenshot.

## What was measured

| Source | How | What it showed |
| :--- | :--- | :--- |
| linear.app | Live DOM probe, 1440×1000 | `#08090A` canvas, `#F7F8F8` ink, Inter, 13px dominant text, radii 8/12/9999, row heights 28/24/32, elevation built from inset 1px rings |
| raycast.com | Live DOM probe | `#07080A` canvas, 13px dominant text, radii 11/8/6/20, buttons 40px tall with a five-layer shadow stack including an inset white top edge |
| vercel.com/geist | Live DOM probe | `#FFFFFF` canvas, `#171717` ink, radius 6, borders drawn as `box-shadow 0 0 0 1px` |
| Cosmos ref. 535687710 (Parafins Space) | Screenshot + pixel sampling | Photographic night-sky backdrop; **milky white** sidebar over it; near-white `#F8FAF9` content pane; pure-white cards; single indigo accent; 40px nav rows; 15/13px type |
| Cosmos ref. 1483367334 ("Today") | Screenshot + pixel sampling | Cool grey field `#E1E5E8`; one floating white card `#FBFBFB`; warm header band `#EFEEEA` inside the same card; dashed rail, dashed time pills; black-and-white only, one black chip as the sole filled element; blurred floating composer |

Both references are floating-window designs. They reach it two different ways,
and that difference matters more than the glass itself.

## Nine rules that separate modern from dated

### 1. One neutral ramp, one accent

Every source uses a single hue family for surfaces and text, then exactly one
saturated colour for selection or emphasis. Linear keeps a lavender-blue
`#5E6AD2`-family accent and uses per-object dots for everything else. Raycast
keeps near-black and lets a warm cream glow carry the brand. The Cosmos
reference is pure monochrome with one black chip.

Two accents, or an accent that is also the surface hue, is the fastest way to
look dated. The earlier prototype paired bronze `#8A5A2B` with a teal stage: the
two hues were close in value and both low-chroma, so the accent stopped reading
as an accent. The converted prototype answers that with a neutral ramp and one
indigo `#4F5BD5` accent.

### 2. Type carries the hierarchy, not size jumps

Live measurements cluster hard: Linear's dominant sizes are 16 and 13; Raycast's
are 16 and 13; Geist's are 16, 14, 12. Hierarchy comes from weight and grey
step, not from a wide size ladder. Large sizes get negative tracking (Geist's
display is `-0.05em`, Linear's headings sit around `-0.03em`); small sizes sit at
zero tracking.

The prototype currently spans 38 / 15.5 / 13 / 12 with weight doing very little
work between 12 and 13. The page title is 2.5× the body and sits inside the same
card as a 13px filter row, so the top of the screen is loud and the rest is flat.

### 3. Density is a decision, not a default

The two references are both modern and are dense in opposite directions:

| | Row height | Body size | Rhythm |
| :--- | ---: | ---: | :--- |
| Parafins Space (desktop app) | 40px nav, 76px file rows | 15px | Airy, product-led |
| Today (mobile card) | 64–72px | 16px | Very airy, editorial |
| Linear | 28px | 13px | Dense, tool-led |

What makes them cohere internally is that *every* vertical measure belongs to
the same scale. The prototype mixes a 62px record row, a 38px nav row, a 30px
filter row and a 13px label, without a shared step. It reads as neither airy nor
dense — it reads as undecided.

### 4. Elevation is a hairline plus one soft ambient shadow

Raycast's button shadow is five layers, but four of them are 1px insets: a white
top edge and a black bottom edge. Linear's cards are `inset 0 0 0 1px
rgba(255,255,255,.05)` plus a 32px ambient. Geist draws every border as a
1px `box-shadow` ring so it never shifts layout.

Nobody uses a large drop shadow on a list row. Shadows belong to surfaces that
float above other surfaces — the window, a popover, the composer — and nowhere
else.

The prototype puts a shadow on the work card, the record card, the context card,
the selected row and the composer: five shadows on one screen. That is why the
record screen looks busy even though it has few elements.

### 5. Glass needs something worth frosting

This is the most important finding for the current design.

The Cosmos reference works because the backdrop is a *photograph*: large areas of
sky, a horizon, a bright cloud mass. Blurring it produces visible colour drift
across the window, and the milky sidebar reads as a material.

A low-frequency gradient plus a 14%-opacity star speckle has almost no
information to blur. The result is a flat grey wash: the window looks like a
slightly dirty rectangle rather than glass. Worse, because the backdrop is dark
and the window tint is dark, the frosted rail has to carry its own light ink
tokens to stay readable — an exception that then has to be maintained everywhere.

Two viable fixes:

- **Give the stage structure** — two or three large, soft colour fields with a
  real hue and value difference, plus one directional light. Then the glass has
  something to pick up.
- **Make the window milky rather than tinted** — light glass over a light stage,
  as in the reference, so the rail is a light material and the paper inside is
  only slightly brighter than it.

### 6. Three depth levels, not five

Reference A: backdrop → window glass → content. Reference B: field → card →
content. Both are three levels, and the third level is flat.

The prototype currently stacks stage → tinted shell → frosted rail → paper work
card → record card → selected row → composer glass. Seven levels. Each one costs
a border, a shadow or a blur, and together they cancel out: nothing looks raised
because everything is.

### 7. Radius scales with the object

Observed: window 14–26, card 10–14, control 6–8, pill 999. The rule everyone
follows is that a radius never exceeds roughly half the height of the element it
is applied to, and child radii are smaller than parent radii.

The prototype gives a 22px radius to a record card nested inside an 18px work
card — the child is rounder than the parent, which inverts the material logic.

### 8. One filled element per view

Reference B has exactly one black chip in the entire card. Linear has one white
primary button. Raycast has one white Download button. Everything else is text,
hairline or grey fill.

The prototype fills the selected record, the composer's send button, the active
filter, the active nav row and the primary action — five filled elements
competing in one viewport.

### 9. Whitespace is uneven on purpose

Large gaps separate groups; small gaps bind elements inside a group. Reference B
uses ~26px between records and ~8px between a record's lines. Linear uses 28px
rows with no internal gap and 24px between sections.

The prototype's spacing is closer to uniform, which flattens the grouping and
makes the timeline harder to scan. This is the main reason it feels less
"efficient" than a dense tool: the eye has no group boundaries to jump between.

## Diagnosis of the current prototype

1. The stage has too little structure for the glass to read as glass.
2. Seven material levels cancel each other out.
3. Bronze on teal is a muddy accent pairing; it does not read as emphasis.
4. Five filled elements compete in the record view.
5. The type ladder is wide at the top and flat in the middle.
6. Vertical measures come from four different scales.
7. Child radii exceed parent radii.
8. The timeline carries four micro-signals per row (rail, time pill, kind label,
   tag chip) where the reference carries two (rail, time pill).

None of these are UX problems. They are all craft problems, and they are the
reason the previous, flatter design read better.

## Three candidate directions

All three keep the floating-window idea the direction was asked for. They differ
in where the depth comes from.

### A · 雾光 — milky glass on a lit stage

Light stage with large soft colour fields; a light, milky window; near-white
paper inside; one saturated indigo accent. Closest to the Parafins reference.

- Stage: three large radial fields over a cool grey base, 8% grain.
- Window: `rgba(255,255,255,.58)` + `blur(42px) saturate(165%)`.
- Rail: `rgba(238,243,250,.5)`, no separate ink tokens.
- Accent: `#4F5BD5`. Filled elements: primary button and the active filter only.
- Type: 13px UI, 14.5px record, 30px title.
- Radii: 26 / 13 / 8 / 15.

### B · 石墨 — near-black, dense, hairline structure

No glass at all. A near-black canvas, 1px inset hairlines, one violet accent,
28px rows, 13px text. Closest to Linear. Fast to scan, but loses the "card on a
background" feeling the direction asked for.

### C · 纸白 — warm paper, no glass

A warm neutral field, one flat floating card with a wide soft shadow, hairline
rows, one copper accent, larger type. Closest to the Today reference, and the
most legible for long writing.

## Recommendation

**A**, with two rules borrowed from C: exactly three depth levels, and only one
filled element per view.

Reasons:

- It keeps the requested "main interface is a card on a background layer".
- The milky light glass removes the need for a separate rail ink palette, which
  is the single largest source of exceptions in the current stylesheet.
- A cool light stage with a saturated accent is the pairing that currently reads
  as modern across all measured sources; bronze-on-teal does not.
- It does not require a photographic backdrop, which the product cannot ship.

Direction B is the safer "efficient tool" answer and would be the right choice if
scan speed outranks atmosphere. Direction C is the right choice if the product
should read as a writing surface first.

## Next step

Rebuild tokens and the record screen as a proof, then the document screen. The
record screen is the fastest way to judge the language because it carries the
timeline, the composer, the context rail and the selected state at once.

### Revision, same day: one plane

The first proof still split the window into two panes — a frosted rail with a
1px divider, and a card that swallowed the whole right column including the top
bar. That is the structure the research says to avoid: two materials at the same
depth cancel each other, and a bordered control inside a bordered bar re-draws
the panes the glass just removed.

The revised window — first built as the Mist study, now carried by the prototype
— applies four rules that follow from the measurements above:

- The rail paints nothing. It sits on the window plane and draws no divider.
- The chrome is part of the plane: transparent, borderless, collapsible.
- The content is one white card, and the page head belongs to the card rather
  than to the scroll.
- The plane itself must carry small text: it is a light neutral at 86% opacity,
  not a tinted wash, because at 34% the stage turned it blue and `--ink3` fell
  to 2.8:1.

This also revises rule 5 in a useful way: glass still needs something worth
frosting, but the thing worth frosting is the *card sitting on it*, not the rail.

### Second revision, same day: the list is the product

Once the plane was right, three parts of the list still read as objects from a
different system. Each fix came from the same question: *what is this thing made
of?*

- **The rail was 224px against a 740px measure** — a third of the reading width.
  It read as a second column with contents rather than a nav strip. At 176px it
  stops competing with the text.
- **Selection was a rounded panel with an accent left rule.** Ten pixels of
  radius and a saturated rule made one row a different material from the twelve
  around it — and the language already says lists are lines, not cards. Selection
  is now a square band that bleeds the stream's gutter on both sides, the same
  band as hover one step stronger, with the row's own time pill and node changing
  state. Nothing new appears; existing marks change.
- **Scrollbars were furniture.** A permanent thumb plus a visible track is a
  control surface permanently in the reading column. The thumb now appears only
  while the surface is scrolling and fades 700ms after it stops. Hover is
  deliberately not the trigger — the pointer rests over the column most of the
  time, so a hover-revealed thumb would never be hidden.
- **The composer was a bordered field with a filled send key** — that is the
  chat input's shape, and the same product cannot use it for both "ask me
  anything" and "append to my journal". At the live end the composer is now an
  ordinary record row that happens to be editable: same time column, same hollow
  node, same type, `↵ 记下` as text. It detaches into a slim bar only when the
  reader scrolls away, keeping the node so it still reads as the same object.

The generalisable rule: **state changes marks, it does not add materials.**
Hover, selection and focus should move an existing mark — a node, a pill, a
wash — rather than introduce a panel, a rule or a shadow that the resting state
does not have.

