# ADR-0226: The Accessibility Promises Are Asked of the Screen

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the same sweep as `ADR-0220`–`ADR-0225`: the
  design system's §8 is a list of promises, and three of them had never been
  asked of a running window)
* **Scope**: `scripts/accessible-controls-probe.mjs`,
  `docs/guides/ui-probes.md`, `docs/design-system.md` §8;
  `docs/product/zh-cn/features/F-OE-004.md` (the outline), `F-OE-002` (the rail)

## Context

§8 of the design system is written as a list of facts about the interface:

* *"A checkbox is a real `<input>` with an accessible name."*
* *"Where you are within a set of things is stated, not only drawn: one row of a
  note's outline carries `aria-current="location"` … and a destination in the
  rail carries `page`."*
* *"Focus order follows reading order."*
* and, unstated but implied by all of them, **every** control can be named —
  which for an icon-only button can only come from an attribute, and is the
  classic silent failure: a picture of a plus sign is nothing to a screen reader.

Each is a claim about what a reader *meets*, not about what the code contains, so
each is checkable — and none of them had been checked on a running screen.

## Decision

### 1. One probe asks the four questions

`scripts/accessible-controls-probe.mjs` walks the six screens and asks:

1. **every visible control has an accessible name** — `aria-label`,
   `aria-labelledby`, `title`, its own text, `alt`, or a placeholder;
2. **the tab sequence follows the document** — Tab is pressed down the screen and
   the order the stops arrive in is compared with those elements' order in the
   DOM, which is what "reading order" means to a keyboard. A backwards step is a
   failure, and the message says how many;
3. **the rail says where the reader is** — the destination for the current route
   carries `aria-current="page"` (checked by its name, so the right row has to be
   the one that says it);
4. **a note's outline states the current location** — at least one row carries
   `aria-current="location"`.

### 2. The elements hidden from readers are not asked

`aria-hidden="true"` subtrees, `display: none`, zero-sized and invisible elements
are skipped: a control nobody can reach is not a name that has to exist. What is
measured is what the reader meets.

### 3. It is falsifiable by deleting one name

**Measured**: removing `aria-label="记一条"` from the timeline's icon-only
compose button (a plus sign, no text) makes the probe fail with
「/timeline：有 1 个控件没有可访问名字：button.mr-1 rounded-full bg-primary p-2 …」;
putting it back passes all seven checks. That button is exactly the case the check
exists for: without the attribute it is a picture.

## Consequences

* An icon-only control without a name fails a probe by name instead of reaching a
  screen-reader user as "button".
* The rail's and the outline's `aria-current` values are held where they are
  read: a route change that forgets to move `page` is caught, and so is an
  outline that stops marking the section the reader is in.
* "Reading order" is now a measured property of six screens rather than a
  sentence; a portal or a positive `tabindex` that reorders the walk fails.

## Named, not hidden

* **Not a screen-reader run.** Nothing here speaks; a real assistive technology
  (`VoiceOver`) is still the only thing that can say whether the result *reads*
  well. What is checked is the data those readers consume.
* **Not contrast.** §3 states roles, not ratios, and a contrast audit is its own
  piece of work with its own decisions (which greys are decorative).
* **Not every line of §8.** The media bullets (an image carries its file name, a
  recording carries its transcript) are not measured here; they need a note with
  media in it, and are named as the next row rather than implied to be covered.

## Alternatives considered

* **An axe-core run.** Rejected for now: a general tool would report a mixture of
  things, several of them not this product's promises, and the gate needs
  failures that point at a rule. (It remains a reasonable second opinion later.)
* **Testing names in jsdom.** Rejected: the accessible name depends on what is
  rendered and visible, and the tab order depends on a real focus order with real
  scroll offsets — which is the same lesson `ADR-0223` learned about menus.
* **Leaving it to review.** Rejected: an icon button missing its label looks fine
  in a screenshot, which is exactly how it survives review.

## Compliance

* `scripts/accessible-controls-probe.mjs` — seven checks (six routes plus the
  note outline), all green on the demo workspace: every control named, every tab
  walk in document order (14 stops each), every rail marked, the outline marked.
* The mutation in §3 was measured and reverted.
* `pnpm verify` stays the gate; the probe is listed in `docs/guides/ui-probes.md`.
