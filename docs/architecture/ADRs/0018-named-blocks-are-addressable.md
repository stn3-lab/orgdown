# ADR-0018: A Named Block Is Addressed Inside Its Document

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `F-OE-001`, `F-OE-009`, `F-OE-003`; `packages/orgdown-core`, `apps/web`

## Context

`F-OE-001` asks for blocks: a paragraph, a table, a figure, a list — each one
something a person can point at. `F-OE-009` gives us the two coarser units and
they work: a document (`orgdown://note/reading`) and a section inside it
(`…/reading#interval-repetition`, `ADR-0015`). What is missing is the unit below
a section — "the thing you said in that paragraph" — and three questions come
with it:

1. **Where does a block's identity live?** An internal id per paragraph, or
   something in the text?
2. **How is it written, and read by something that is not us?**
3. **What does a reference to one mean for the graph?**

`ADR-0002` answers the first: the text is the truth, so an identity that exists
only in an index is an identity that is lost by copying the file. `ADR-0015`
answers the third for sections, and the same reasoning applies here.

## Decision

### 1. A block is named in the text, with Org's own keyword

```org
#+NAME: 间隔的那句话
每次"想起来"都在加固那条路径。
```

`#+NAME:` is Org Mode's mechanism for naming an element, so Emacs, `ox-html` and
every other Org tool already understand the file. Nothing is generated: a block
has a name because a person gave it one. A paragraph without a `#+NAME:` is not
addressable, the same way a section without a heading is not.

A name is a label a person types, so it is matched ignoring case and surrounding
whitespace, and two blocks with the same name are the user's ambiguity rather
than something to reject: the first in the document wins, and the reading
surface shows the other as unreferenced text.

### 2. A reference to it is `[[name]]`, and `((name))` is accepted

| Spelling | Who reads it |
| :--- | :--- |
| `[[name]]` | Org Mode itself: this is what links to a `#+NAME:` element |
| `((name))` | OrgDown, and everyone who has used Logseq or Roam |

The canonical spelling is Org's, because a file has to keep meaning something
outside this application. `((name))` is accepted because it is what people type,
and the editor highlights both; in Emacs it reads as plain text, which is a
smaller loss than a link that cannot be written the short way.

Unlike a workspace reference, a bare-name link is **not** a URI: it has no
slug to resolve against and no meaning outside the document it sits in.

### 3. The name resolves inside the document, and the fragment namespace is shared

`#+NAME:` and the section anchors of `ADR-0015` are the same namespace, because
they answer the same question — "where in this document" — and a second
namespace would mean a reference syntax that has to say which one it means.

Resolution order, which is the whole rule:

1. A name **the user wrote** wins over one we derived: a matching `CUSTOM_ID` or
   `#+NAME:`.
2. Between two written names, the one **earlier in the document** wins.
3. Only then do the anchors derived from heading titles apply.

Cross-document references therefore need no new syntax: a block in a note is
`orgdown://note/reading#间隔的那句话`, and the section picker of `F-OE-009` lists
named blocks beside headings because both are places to land.

### 4. The graph stays document-level

A `((name))` or `[[name]]` reference does not create an edge. The link graph
counts documents pointing at documents (`ADR-0015`), and a block reference is
navigation inside one file: treating it as an edge would put a node in the graph
for every named paragraph while telling the reader nothing about which document
to open.

An unresolved name is displayed rather than treated as an error — the same rule
dangling workspace references already follow.

### 5. No transclusion

`F-OE-001` US-OE-001.2 AC4 asks that an embedded block reflect later edits to its
source. Embedding is not part of this decision: it would put a second copy of
the content in the file, and two copies of the truth is exactly what
`ADR-0002` exists to prevent. A block reference points; the reader follows it.

## Consequences

### Positive

* A paragraph can be cited without anybody assigning ids first, and the citation
  survives copying the file, syncing it, or opening it in Emacs.
* No new reference syntax, no new graph, no second index: the section machinery
  of `ADR-0015` carries it.
* A file that has never been opened in OrgDown still has addressable blocks if
  its author wrote `#+NAME:`.

### Negative

* Only blocks someone named are addressable. An unnamed paragraph is not, and
  auto-numbering paragraphs was rejected for that reason (`ADR-0002`: an id that
  shifts when a paragraph is inserted above it is not stable).
* `((name))` is OrgDown's spelling, not Org's, so a file that uses it reads as
  text elsewhere. The canonical `[[name]]` is offered for anything that has to
  travel.
* A name that collides with a heading's derived anchor is ambiguous, and the
  document-order rule decides it silently. The alternative — refusing the name
  — would mean the application editing what the user wrote.

## Alternatives considered

* **An id per paragraph, in a hidden index.** Loses block identity the moment
  the file leaves us, and shifts whenever a paragraph is inserted above.
* **`<<target>>` and `<<<radio>>>` targets.** Org's radio targets, and they
  would come with a second vocabulary (`((…))` expanding to the target's text),
  which is the transclusion this decision refuses.
* **A `:PROPERTIES:` drawer on every element.** Org property drawers belong to
  headlines; paragraphs do not have them, and inventing one would produce files
  Emacs reads as text.
* **A workspace-wide block namespace.** Two notes may each name a block
  `间隔`; making that a collision would make the unit of work the workspace
  instead of the document, and a block reference would stop meaning "in here".

## Compliance

* A block's identity lives in the file, as `#+NAME:`, and never only in an index.
* Reading and writing preserve every byte outside the lines a change owns.
* Named blocks resolve within their own document; nothing is looked up across
  the workspace by name.
* The link graph is unchanged: documents point at documents.
* An unresolved reference is displayed as such and never silently dropped.
* No content is copied by referencing it.
