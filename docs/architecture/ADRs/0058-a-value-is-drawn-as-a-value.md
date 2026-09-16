# ADR-0058: A Value Is Drawn as a Value, in the Application's Own Words

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`shared/components/{OrgText,org-token-classes}.ts`,
  `shared/lib/date/task-due.ts`, `shared/components/due-tone-classes.ts`,
  `features/task-views/*`, `pages/TasksPage.tsx`); `packages/orgdown-core/src/index.ts`
  (`IS_PLANNING_LINE`); `F-OE-003`, `F-TPM-001`; `ADR-0029` (two dates, two meanings),
  `ADR-0043` (markup is markup), `ADR-0057` (the reading surface draws the document)

## Context

`ADR-0057` took the punctuation out of the reading surface — heading stars, `:PROPERTIES:`,
`:END:` — and stopped there on purpose, naming three things it left as written. They are not
punctuation; they are **values**, and every one of them already had a better rendering somewhere
else in the application:

| In the file | What the app says elsewhere | What the reading surface said |
| :--- | :--- | :--- |
| `* TODO 交报告` | the task list draws `TODO` as a chip | orange bold text, inline |
| `* [#A] 交报告` | the board says `#A` | `[#A]`, brackets and all |
| `* 怎么安排 :方法:` | the note card says `#读书`, search says `方法` | `:方法:` |
| `  DEADLINE: <2026-09-21 Mon +1w>` | `describeDue` says 「截止 9月21日」 (`F-TPM-001`) | the line, verbatim |

So a task carried two spellings depending on which surface was looking at it: the agenda said
「截止 9月21日」 and the note it was written in said `DEADLINE: <2026-09-21 Mon +1w>`. That is the
same disagreement `ADR-0055` removed for the text face and `ADR-0057` removed for headings.

## Decision

### 1. A keyword, a priority and a tag are chips

They are values, and a value reads as one: the grouped-background chip in the colour that says
what it is. The rule lives in the shared token map (`org-token-classes.ts`), so both surfaces draw
it — the same trade `org-modern` makes inside Emacs (R33), where a `TODO` is a face rather than a
word.

* `[#A]` → `#A`, which is what the board calls the same priority; an empty `[#]` — Org's "no
  priority" cookie — says nothing and is drawn as nothing.
* `:方法:` → `方法`: the colons are the headline's tag *list*, not part of the tag, and
  `normaliseTag` is the same function the search index uses, so a chip and a search cannot
  disagree about what a tag is called. A `#读书` typed in prose keeps its `#`, because the note
  card, the search results and the timeline all spell it that way.
* A run of headline tags (`:a:b:`) ends by swallowing its closing colon: the tokenizer gives each
  tag the colon *before* it, so the delimiter between two tags belongs to the second one and the
  one after the last belongs to nobody.

### 2. A planning line is when something happens

`DEADLINE: <2026-09-21 Mon +1w>` becomes 「截止 9月21日」 and 「重复 +1w」, in the words the agenda
has used since `F-TPM-001` (`describeDue`, `DUE_TONE_CLASSES`) — the same function, so the two
surfaces cannot drift.

The countdown window is **off** here (`warningDays = 0`) and that is a decision, not an oversight:
「还有 N 天」 is a question about *today*, and the agenda is the surface that answers it. A note
read in a month must not quote a number it no longer means. Being late is still said — 「截止 昨天
· 逾期 1 天」 — because that is a fact about the date itself.

### 3. The vocabulary moves to `shared`

`describeDue`, `dueBucketOf`, `DUE_TONE_CLASSES` and the rest were in
`features/task-views/model/task-due.ts`. A shared renderer may not import a feature, and threading
a renderer through every `OrgText` caller would have made "does a date read properly here" a
decision of each caller — the same mistake `ADR-0056` avoided for links. So the vocabulary became
shared (`shared/lib/date/task-due.ts`, `shared/components/due-tone-classes.ts`) and `OrgText` draws
planning lines itself. Every surface that renders a document gets it, including the hover preview.

## Consequences

* A task, a tag and a deadline look the same wherever they are looked at. That was the point.
* The tag chip's click contract improved as a side effect: it now hands the caller the *written*
  form (`#work` / `:work:`), which is guaranteed to match a search, rather than the tokenizer's
  internal shape (`:work`).
* `OrgText` gained a rule about headline tags and one about planning lines. It is still a
  renderer: both rules come from core (`normaliseTag`, `IS_PLANNING_LINE`, `parsePlanningLine`) and
  from shared vocabulary, not from a workspace.
* The move touched five importers and one test file. Nothing about behaviour changed for the task
  list; the diff is paths.
* A repeater is still shown as Org writes it (`重复 +1w`). Translating `+1w` into 「每周」 is a
  real improvement and a second vocabulary, so it is named here rather than smuggled into this
  change.

## Alternatives considered

* **Pass a renderer in** (`renderPlanningLine`, like `renderAttachment`). It keeps `OrgText` free
  of task vocabulary, and it makes every caller responsible for something that should be true
  everywhere — and the hover preview and the chat would each have had to remember.
* **Show the countdown in the reading surface too.** It needs the user's warning window from the
  workspace settings, which a renderer has no business reading, and it puts a number that expires
  into a document that does not.
* **Keep the raw line, and let the task list own the meaning.** That was the state: the same
  sentence spelled two ways, one of which nobody writes by hand.
* **Translate repeaters, priorities and states into icons** (`org-modern`-style). Icons are a
  different decision — they replace text a reader may be looking for — and the chips here keep the
  words the user typed.

## Compliance

* `apps/web/src/shared/components/OrgText.test.tsx` — a heading's keyword is a chip in the state's
  colour, `[#A]` is drawn as `#A`, a headline's tags lose their colons while `#读书` keeps its
  hash, a planning line becomes 「截止 9月21日」 and 「重复 +1w」 with no `DEADLINE:` left, a late
  deadline says so, nothing counts down, and a tag inside a table cell is still marked.
* `apps/web/src/shared/lib/date/task-due.test.ts` — unchanged and passing at its new path, which is
  the evidence that the move changed no behaviour.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — unchanged and passing: the writing
  surface draws the same classes, since the token map is shared.
* Measured in the running app with a probe (`docs/guides/ui-probes.md`): the demo note's reading
  view contains no `DEADLINE:` and no `:方法:`, shows `TODO` as a `text-semantic-todo` chip, `方法`
  and `#读书` as chips, and the planning line as 「截止 9月21日」 「重复 +1w」.
* `pnpm verify` — the whole gate.
