# ADR-0157: A Rule Can Tidy What Is Already Written, After Showing Its Plan

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `D6`; `F-IA-002` `AC27`/`AC28`)
* **Scope**: `apps/web` (`entities/journal-entry/api/journal-repository.ts`,
  `features/tag-rules/**`, `shared/lib/settings/workspace-settings.ts` reads);
  `F-IA-002`; `ADR-0119` (a rule is a query with an act), `ADR-0075` (plan, then
  write), `ADR-0016` (a batch of writes is one action), `ADR-0036` (an agent
  proposes, the program writes), `ADR-0117` (the rule editor's own defect), `ADR-0002`

## Context

`ADR-0119` gave the workspace rules: a condition in the search box's own language,
and an act — "add these tags". It also named, explicitly, the half it did not
build: *"a rule that reaches backwards **rewrites a past the user was not looking
at**, and the number of files it touches is not something a dialog can be honest
about in one line. The batch half (`AC27`) is therefore a step of its own, with
the plan-then-write shape the importer uses (`ADR-0075`)."*

Every surface said the same thing since: the settings section told the user
"规则不回头改已有的记录", and the rule dialog repeated it. That is honest, and it is
also a wall. A person writes a rule because it describes their material — "everything
about meetings belongs with 会议 and 待跟进" — and then watches it do nothing to the
forty entries that are already there. The sentence explains the mechanism; it does
not answer the intent.

## Decision

### 1. The question is asked from the rule, not from a settings-wide button

Each rule's own row gains **整理已有的…** (`ADR-0157`). The moment a person wants
this is the moment they have just written or changed the condition — they can see
the count in the dialog they typed it into, and the next question is "and what
about what I already wrote?". A single "apply every rule" button would answer a
question nobody asked and would turn several rules into one unreviewable act.

### 2. A plan, because `ADR-0119` was right about the cost

The dialog shows, before anything is touched:

* **how many records change and how many files that is** — `ADR-0119`'s point: a
  bucket file holds a week of entries, so twelve matching entries are not twelve
  files, and a summary that said "12 条记录" while rewriting fifty files would be a
  summary that hid the cost;
* **what each record is called and what it would gain**, capped at fifty rows with
  the remainder counted;
* **how many matches already carry every tag**, which are not work at all and are
  counted apart;
* and one sentence about what is being changed: *"动的只是标签：文字一个字都不改。
  整批算一个动作，一次 Cmd+Z 可以全部退回。"*

`matchingDocuments(query)` is the same engine a rule is judged by (`matchesQuery`),
asked about all of them at once and **uncapped** — a plan for "the matching
documents" has to be a plan for all of them, or the number the reader decides on is
a lie.

### 3. The write is the rule's own act, and one action

Applying calls the batch writer that already existed for this purpose
(`addTagsTo`), with the rule's tags and the targets the user just read. It is
`history.recordAll`: **one `Cmd+Z` takes the whole pass back**, exactly as one
acceptance of a theme proposal does (`ADR-0087`) and one rename does (`ADR-0016`).

A document that already carries every tag the rule adds is not written at all:
the write would be a no-op, and a plan that counted it as work would overstate
what the user is agreeing to.

### 4. Only tags, and only what the condition matched

Nothing about `ADR-0119`'s shape changes: a rule adds tags, never removes them,
never rewrites text, and never runs because a file changed. This record adds the
past to what a rule *can* reach when the user asks; it does not make a rule
autonomous.

### 5. The copy stops promising the wrong thing

The section and the rule dialog used to say "规则不回头改已有的记录". Both now say
what is true: the rule does not look back **on its own**, and the row is where you
ask it to.

## Consequences

* **Measured on the running application** (`demo` dataset, real browser): a rule
  named 把读过的书收起来 with the condition `tag:读书` and the tag `#待整理`.
  * The dialog that writes a rule says: `这个条件现在能找到 3 条记录；新记下的会自动带上
    标签，已经写下的要在「整理已有的…」里点头才会动。`
  * The plan says: `规则「把读过的书收起来」会改动 3 条记录（3 个文件），加上 #待整理。`
    and lists each document with what it would gain;
  * closing the plan writes **nothing**: the timeline still shows zero entries
    carrying `#待整理`;
  * agreeing writes them — `整理好了：3 条记录加上了 #待整理（一次 Cmd+Z 可以退回）。` —
    and the two matching entries on screen now carry the tag (the third match is a
    note, which the timeline does not show);
  * **one `Cmd+Z` takes the whole pass back**: the timeline shows zero again.
* **A rule now means what a person expects it to mean.** The condition describes
  the material; the tags can be applied to the material that exists, once.
* **Named, not hidden**:
  * **One rule at a time**: no "apply everything", §1.
  * **A rule still does not run on its own** over old material: no background
    sweep, no trigger on modification, on a new link, or on joining a project
    (`AC22`, US-IA-002.7), and no per-rule log (`AC23`'s other half).
  * **The plan is read, not stored**: it is recomputed when the dialog opens, and
    nothing about it is kept anywhere — the rule, the query and the workspace are
    the whole truth (`ADR-0002`).
  * **A document that vanished between the plan and the write is skipped**, not an
    error: the targets come from a snapshot the user was reading.

## Alternatives considered

* **Apply on save of the rule**, so the wall never appears. Rejected: a rule that
  rewrites the past the moment it is typed makes every keystroke a possible
  workspace-wide write, and `ADR-0119` §4's promise — a rule can never break a
  capture — would be joined by its opposite.
* **Apply silently in the background** (the "silent intelligence" reading of the
  PRD). Rejected: `ADR-0036` is the standing decision — an agent may propose, the
  program writes when the user says so — and nothing here has asked an agent
  anything. Bulk-applying a rule the user wrote is still a write over their own
  past.
* **Put it in the review page**, as the section's own comment once suggested.
  Rejected: the review is what the *workspace* found; this is a question the user
  asks right after writing a rule, and a path that starts in settings cannot end
  in a page they have to know about.
* **Show only a count** ("会改动 3 条"). Rejected: `ADR-0119` refused exactly this
  — one line cannot be honest about the cost — and a list is what lets the reader
  notice a condition that reaches further than they meant.

## Compliance

* `apps/web/src/features/tag-rules/model/rule-plan.test.ts` — what would change,
  what the files cost, a document that already has every tag being left out and
  counted apart, case-insensitive comparison, normalised tags, and an empty match.
* `apps/web/src/features/tag-rules/components/TagRulesSection.test.tsx` — the plan
  appears before anything is written, agreeing writes the tags and says so, and a
  condition that matches nothing says that instead of offering the button.
* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` —
  `matchingDocuments` describes documents from both families with their files and
  their tags, and two entries of one week count as one file.
* Measured on the running application: the observations in Consequences,
  screenshotted (`/tmp/apply-rule-plan.png`, `/tmp/apply-rule-done.png`), with the
  undo checked by pressing `Cmd+Z` once.
* `pnpm verify` — the whole gate.
