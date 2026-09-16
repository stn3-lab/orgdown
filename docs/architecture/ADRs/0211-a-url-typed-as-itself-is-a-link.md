# ADR-0211: A URL Typed as Itself Is a Link

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the boundary `F-OE-006` recorded as "把
  **句子里的裸地址**变成可点链接（那是"一句话里有什么"的改变，属于分词器）")
* **Scope**: `packages/orgdown-core/src/org/inline.ts` (`bare-link`,
  `parseBareLink`), `packages/orgdown-export/src/{html,docx}.ts`,
  `apps/web/src/shared/components/OrgText.tsx` and
  `org-token-classes.ts`, `scripts/bare-link-probe.mjs`; `ADR-0095` (a video
  address alone on a line is a card), `ADR-0064` (code is drawn as code)

## Context

Pasting a link into a note meant wrapping it by hand. The reading surface drew a
bare address as words, and that was a **recorded decision**, not an oversight —
the editor's test said so in as many words: "Org has one way of writing a link
(`[[…][…]]`), and making every address in prose clickable is a change to what a
sentence contains, which is its own decision."

The premise of that sentence is not true of Org. Measured on Emacs 31.1: a plain
`https://…` in a sentence **is** a link in the exported page, its label is the
address, and the sentence's own punctuation is not part of it —
`see https://example.com/a, and` links `https://example.com/a`. A closing bracket
the address opened is kept (`…/Foo_(bar)`) and one that closes the sentence is
not (`(https://example.com/d)`).

So the decision is made now, the other way, with Org as the evidence.

## Decision

### 1. A URL is a token of its own

`bare-link`, not `link`: it was not written as a link, it has no target and no
label (the address is both), and a surface that wants to distinguish "somebody
wrote a link" from "somebody typed an address" has to be able to tell them
apart. `parseBareLink` answers what may end one — Org's own rule above — in one
place, so every surface trims the same characters.

### 2. The token ends where the address ends

The trailing punctuation is **not in the token**: the tokenizer shortens the
`bare-link` range to the address, so the comma after it stays in the gap between
tokens, which every renderer already draws as text. This is the whole reason the
rule lives in the tokenizer: a renderer that walked tokens and copied the gaps
gets the sentence right for free, and the one renderer that replaces matches
(`html.ts`) writes the tail back explicitly.

### 3. It is a link everywhere a written link is one

The reading surface (an `<a>` that opens a new tab), the editor's highlighting
(the same class as a written link), the HTML and EPUB exports, and Word (a real
external hyperlink). Markdown leaves the text alone, because every Markdown
reader autolinks it.

### 4. And it is not a workspace reference

The graph, the `link:` query and everything built on them read `orgdown://…`
only (`ADR-0151`), so a pasted address never becomes a dangling reference. A
sentence that mentions a page is not a document pointing at a document.

## Consequences

* Pasting an address works. The sentence keeps its punctuation and its words,
  and the address is pressable in the reading surface and in every export that
  can carry a link.
* The embed rule is untouched (`ADR-0095`): an address **alone on its line** is
  still a card for the sites this application embeds, and an address inside a
  sentence is still not a card — it is a link.
* Words that merely look like an address (`https://` with nothing after it) stay
  text: `parseBareLink` refuses what has no address left after trimming.

### Named, not hidden

* **Only `http://` and `https://`.** Org also linkifies `mailto:`, `ftp:`,
  `news:`, `shell:` and two Emacs-specific schemes; of those, this application's
  own link handling already understands `mailto:` — reading it as a bare link is
  a smaller step, and it is not taken here.
* **The tokenizer's pattern is permissive; the trimming is the rule.** A regex
  cannot express Org's balanced-bracket case, which is why the trim is a
  function — three callers, one answer. A reader who wants to see the difference
  can look at `parseBareLink`, which is also where the next edge case is added.
* **A URL that is the whole line is still shown as text by the reading surface**
  when it is not an embed: `ADR-0095`'s card rule and this one do not interact,
  and a line that is nothing but an address now reads as a link with nothing
  around it — which is what it is.
* **Nothing is fetched.** No title, no favicon, no preview: a link card is a
  different feature (`F-OE-006` AC3), and it needs the network.

## Alternatives considered

* **Keep the old decision and say so in the docs.** Rejected: the premise was
  wrong (Org does linkify), and the cost is paid on every paste — the most
  ordinary act there is in this application.
* **Trim in each renderer.** Rejected: three implementations of one rule, and
  the failure mode is invisible — a swallowed comma, which is exactly what the
  first version of `html.ts` did here.
* **Make it a `link` token with the address as both target and label.** Rejected:
  the editor's live preview hides a written link's syntax and shows its label,
  and there is no syntax to hide; and `[[https://…]]` and `https://…` would
  become indistinguishable to any surface that wants to say which was written.
* **Linkify `mailto:` and the rest of Org's schemes too.** Rejected for now:
  `mailto:x@y` in a sentence is rarer and its handling (`classifyLink`) is a
  separate question; `http(s)` is what people paste.
* **Fetch the page's title for the link's text.** Rejected: a network request
  from a reading surface, and the address is what the author pasted.

## Compliance

* `packages/orgdown-core/src/org/inline.test.ts` — the token is its own kind, its
  range stops before the sentence's punctuation, `parseBareLink` trims `. ,` and
  an unbalanced `)` while keeping `…/Foo_(bar)`, and refuses `https://` with
  nothing after it.
* `packages/orgdown-core/src/org/links.test.ts` — a typed URL is **not** a
  reference the graph has to resolve.
* `packages/orgdown-export/src/html.test.ts` and `docx.test.ts` — the exported
  page and the Word file carry the link, and the sentence's comma survives
  (**putting the punctuation back inside the token fails the HTML case**).
* `apps/web/src/shared/components/OrgText.test.tsx` — the reading surface renders
  it as a new-tab link, the words around it stay, and the old "a video address in
  a sentence is not a card" case now says the address is a link and still not an
  embed.
* `node scripts/ui-probe.mjs scripts/bare-link-probe.mjs --seed demo` — the real
  application: a sentence with an address in it, the card's link pointing at that
  address, **the comma and the words after it still on screen**, and pressing it
  opening a new page at that address. **With the tokenizer's trim removed the
  probe fails** ("句子被改动了（逗号或后面的字没了）").
* `pnpm verify` — the whole gate, which packages and checks the application.
