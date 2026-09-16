# ADR-0247: A Completion List Is an Offer

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the last item `A8` had left: 「需要**选择**的空白
  （补全列表）」), superseding `ADR-0195`'s *"Implement the completion list too"*
  alternative
* **Scope**: `packages/orgdown-core/src/workspace/templates.ts`,
  `apps/web/src/features/templates/components/TemplateBlanksDialog.tsx`,
  `scripts/template-blanks-probe.mjs`; `ADR-0195` (a template can ask)

## Context

`ADR-0195` gave templates questions: `%^{question}` and `%^{question|default}`
are asked for in a form before anything is written. The third shape Org reads,
`%^{question|first|second|…}`, was **left as written**, and the record gave two
reasons — one of them a measurement, one of them a missing control:

> `%^{选项|甲|乙}` | The first value is the default, the rest are a **completion
> list**

…while the source comment beside the code said the opposite:

> `%^{question|first|second|…}` — **a completion list**, which the same
> measurement shows is not a default at all.

Those cannot both be true, and the difference decides what an unfilled field
means. So it was measured again, on Emacs 31.1 / Org 9.8.7, by calling
`org-capture-fill-template` with its reader stubbed:

```
TEMPLATE "%^{选项|甲|乙}"
  OUT  "甲"
  ASK  ((:completing "选项 (default 甲): " :collection ("乙") :require-match nil :initial nil :def "甲"))
TEMPLATE "%^{选项|甲|乙|丙}"
  OUT  "甲"
  ASK  ((:completing "选项 (default 甲): " :collection ("乙" "丙") :require-match nil :initial nil :def "甲"))
TEMPLATE "%^{选项}"
  OUT  ""
  ASK  ((:completing "选项: " :collection nil :require-match nil :initial nil :def nil))
```

**The `ADR-0195` table was right and its source comment was wrong.** The reader
is handed `def` = the **first** value and `collection` = the rest; an empty
answer takes the first value, and `require-match` is **nil**, so the list is
something to pick from rather than a set the answer must be inside.

## Decision

**Read the completion list, offer it, and do not enforce it.**

* `readTemplateBlanks` returns a third field, `options`, for
  `%^{question|first|second|…}`: `default` is the first value and `options` are
  the rest — exactly the two arguments Org hands its reader. An empty candidate
  (`%^{a|b|}`) is not a candidate and is dropped; an empty **default**
  (`%^{a||b}`) is still a default.
* The blanks form pre-fills the field with the default (as it already did for
  two-part blanks) and attaches a `datalist` of the candidates, so the control
  offers them the way a browser does — and **typing something else still works**,
  because that is what `require-match` nil means. A line under the field says the
  candidates in words: 「模板给的候选：定稿、归档——也可以写别的。」
* Nothing else changes: the answers are still taken literally, the form still
  asks per occurrence, and the date codes still expand first.

## Consequences

* **Measured end to end** (`scripts/template-blanks-probe.mjs`, real browser,
  real workspace; the template now carries `状态：%^{状态|草稿|定稿|归档}`):

  ```
  表单里写着：不填就用「我」。
  输入框里得到：* 排期 / 记录人：我 / 状态：草稿
  从同一个模板新建的笔记，正文是：* 排期 / 记录人：我 / 状态：搁置
  ```

  the field starts at **草稿** (the first value), the form names the candidates,
  the control carries them as its list — and the note written from the same
  template holds **搁置**, a value the list does not name.
* **Falsifiable, measured and reverted**: putting the completion list back to
  "left as written" makes the probe time out waiting for the 状态 field — the
  question would never be asked, and `%^{状态|草稿|定稿|归档}` would land in the
  text. Restored, the probe passed again.
* Core tests cover the reading (options in order, a blank default, an off-list
  answer, an empty answer meaning the default); the dialog's own test covers the
  control (pre-filled default, candidates named **and** attached, an off-list
  value submitted). Web suite **2313 tests**.
* `ADR-0195`'s alternative is corrected where it stands, with a pointer here —
  the part of that record that *is* a decision (`%^{name}` and `%^{name|default}`)
  is untouched.

## Named, not hidden

* **The candidates are the profile's, not a rule.** `require-match` nil means
  the application cannot tell a typo from a choice, and does not try: a template
  that wanted a fourth studio gets it.
* **No completion for the other two shapes.** `%^{question}` has nothing to
  offer, and `%^{question|default}` has exactly one value — which is already in
  the field.
* **The `datalist` is the browser's control**, so its popup is drawn by Chromium
  and not by this design system; the line beneath the field is what says the
  candidates in the interface's own words.
* **Not measured on other platforms.** The control is HTML, so it is Playwright's
  Chromium here and the Electron shell's Chromium in the packaged application;
  no other engine was looked at.

## Alternatives considered

* **A `<select>` that only allows the listed values.** Rejected: Org allows a
  value outside the list, and the honest reading of the measurement is an offer.
  A form that refuses a name the user typed is a form that knows better than the
  person filling it in.
* **Leave it as written and let the author see it.** Rejected: this is what
  `ADR-0195` did, and what it produces is a template that is visibly broken for
  anyone using such a blank — the text lands in the note with `%^{…}` in it.
* **Ask a question for each candidate ("定稿? 归档?").** Rejected: that is a
  different interaction with a different meaning (a decision tree), and Org's is
  a single field with suggestions.
* **Keep the first value as a candidate too.** Rejected: the measurement shows
  the collection excludes it, and the field already holds it.

## Compliance

* `packages/orgdown-core/src/workspace/templates.ts` (`TemplateBlank.options`,
  `blankOf`), `templates.test.ts` (the measured shape, and the four answers).
* `apps/web/src/features/templates/components/TemplateBlanksDialog.tsx` (the
  list and the sentence), `TemplateBlanksDialog.test.tsx` (two tests).
* `scripts/template-blanks-probe.mjs`, `docs/guides/ui-probes.md` (its row),
  `docs/architecture/ADRs/0195-a-template-can-ask.md` (the corrected
  alternative), `docs/product/zh-cn/backlog.md` (`A8`).
* `pnpm verify` stays the gate.
