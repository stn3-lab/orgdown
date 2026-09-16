# Org corpus — provenance

Ported from the sibling `orgdown-vscode` repository by
`node scripts/port-fixtures.mjs`, which is the only thing that writes here.
Re-run it when that corpus changes.

* Source: https://github.com/san-chang/orgdown-vscode
* Commit: 1e88ab5711e0fe94144a224f50a776bcf92c17fb
* Ported: 2026-09-14T10:38:53.315Z

The inputs are the unescaped fixture text: inside the source files a leading
comma escapes a line that would confuse the fixture parser, and that comma is
not part of the Org Mode text.

Not ported: `0000-org-guide.org` and `0001-org-manual.org`, which are Org Mode
documentation under the GNU Free Documentation License.

| File | Case |
| :--- | :--- |
| `F01-headlines/01-headlines.org` | Headlines |
| `F01-headlines/02-complete-headline-with-all-elements.org` | Complete headline with all elements |
| `F01-headlines/03-simple-headline-level-1.org` | Simple headline (Level 1) |
| `F01-headlines/04-multi-level-headline-with-todo-level-2.org` | Multi-level headline with TODO (Level 2) |
| `F01-headlines/05-priority-without-todo-level-3.org` | Priority without TODO (Level 3) |
| `F01-headlines/06-complex-headline-with-unicode-and-symbols-level-4.org` | Complex headline with unicode and symbols (Level 4) |
| `F01-headlines/07-level-5-headline.org` | Level 5 headline |
| `F01-headlines/08-very-deep-level-headline-level-6.org` | Very deep level headline (Level 6) |
| `F01-headlines/09-headline-with-too-many-stars-7.org` | Headline with too many stars (7) |
| `F01-headlines/10-no-space-after-stars.org` | No space after stars |
| `F01-headlines/11-multiple-spaces-between-elements.org` | Multiple spaces between elements |
| `F01-headlines/12-multiple-priorities.org` | Multiple priorities |
| `F01-headlines/13-headline-with-only-stars.org` | Headline with only stars |
| `F01-headlines/14-headline-with-only-tags.org` | Headline with only tags |
| `F01-headlines/15-duplicate-tags.org` | Duplicate tags |
| `F01-headlines/16-tag-with-special-characters.org` | Tag with special characters |
| `F01-headlines/17-timestamp-in-headline-text.org` | Timestamp in headline text |
| `F01-headlines/18-headline-with-inline-markup.org` | Headline with inline markup |
| `F01-headlines/19-malformed-progress-cookie.org` | Malformed progress cookie |
| `F01-headlines/20-not-a-headline-no-leading-star.org` | Not a headline - no leading star |
| `F01-headlines/21-not-a-headline-star-not-at-beginning-of-line.org` | Not a headline - star not at beginning of line |
| `F01-headlines/22-not-a-headline-list-item.org` | Not a headline - list item |
| `F01-headlines/23-not-a-headline-escaped-star.org` | Not a headline - escaped star |
| `F01-headlines/24-inactive-parent-with-active-looking-child.org` | Inactive parent with active-looking child |
| `F01-headlines/25-scope-for-deep-headlines.org` | Scope for deep headlines |
| `F02-lists/01-unordered-list.org` | Unordered list (-) |
| `F02-lists/02-unordered-list.org` | Unordered list (+) |
| `F02-lists/03-unordered-list-checkbox.org` | Unordered list checkbox [ ] |
| `F02-lists/04-unordered-list-checkbox-x.org` | Unordered list checkbox [X] |
| `F02-lists/05-unordered-list-checkbox.org` | Unordered list checkbox [-] |
| `F02-lists/06-ordered-list.org` | Ordered list (.) |
| `F02-lists/07-ordered-list.org` | Ordered list () |
| `F02-lists/08-ordered-list-with-counter.org` | Ordered list with counter |
| `F02-lists/09-description-list-item.org` | Description list item |
| `F02-lists/10-description-list-with-markup-in-term.org` | Description list with markup in term |
| `F02-lists/11-description-list-with-no-term.org` | Description list with no term |
| `F02-lists/12-list-item-as-description-term.org` | List item as description term |
| `F02-lists/13-space-indented-list.org` | Space-indented list |
| `F02-lists/14-tab-indented-list.org` | Tab-indented list |
| `F02-lists/15-nested-mixed-list.org` | Nested mixed list |
| `F02-lists/16-not-a-list-star-bullet.org` | Not a list - star bullet |
| `F02-lists/17-show-case-scope-assertions-for-lists.org` | Show Case - scope assertions for lists |
| `F02-lists/18-not-a-list-no-space-after-bullet.org` | Not a list - no space after bullet |
| `F02-lists/19-not-a-list-full-width-dash.org` | Not a list - full-width dash |
| `F02-lists/20-not-a-list-horizontal-rule.org` | Not a list - horizontal rule |
| `F02-lists/21-not-a-list-checkbox-no-space.org` | Not a list - checkbox no space |
| `F03-horizontal-rules/01-basic-horizontal-rule.org` | Basic horizontal rule |
| `F03-horizontal-rules/02-horizontal-rule-with-leading-spaces.org` | Horizontal rule with leading spaces |
| `F03-horizontal-rules/03-longer-horizontal-rule.org` | Longer horizontal rule |
| `F03-horizontal-rules/04-rule-must-have-at-least-5-hyphens.org` | Rule must have at least 5 hyphens |
| `F03-horizontal-rules/05-rule-with-trailing-whitespace-is-a-valid-rule.org` | Rule with trailing whitespace is a valid rule |
| `F03-horizontal-rules/06-rule-with-text-after-is-not-a-rule.org` | Rule with text after is not a rule |
| `F03-horizontal-rules/07-rule-with-tags-is-not-a-rule.org` | Rule with tags is not a rule |
| `F03-horizontal-rules/08-show-case-scope-assertions-for-horizontal-rules.org` | Show Case - scope assertions for horizontal rules |
| `F04-standard-blocks/01-unit-test-markup-begin-quote.org` | Unit Test: Markup Begin (QUOTE) |
| `F04-standard-blocks/02-unit-test-markup-verse-indented-case-insensitive-with-params.org` | Unit Test: Markup (VERSE, indented, case-insensitive, with params) |
| `F04-standard-blocks/03-unit-test-verbatim-begin-example.org` | Unit Test: Verbatim Begin (EXAMPLE) |
| `F04-standard-blocks/04-unit-test-non-match-src-should-not-match-standard-block-rege.org` | Unit Test: Non-match (SRC should not match standard block regex) |
| `F04-standard-blocks/05-unit-test-blockparameterregex-with-quoted-value.org` | Unit Test: blockParameterRegex with quoted value |
| `F04-standard-blocks/06-it-should-handle-escaped-fixture-keywords-in-input.org` | It should handle escaped fixture keywords in input |
| `F04-standard-blocks/07-show-case-scope-assertions-for-standard-blocks.org` | Show Case - scope assertions for standard blocks |
| `F05-src-blocks/01-unit-test-basic-src-block.org` | Unit Test: Basic SRC block |
| `F05-src-blocks/02-unit-test-src-block-with-switches-and-headers.org` | Unit Test: SRC block with switches and headers |
| `F05-src-blocks/03-unit-test-src-block-with-no-language.org` | Unit Test: SRC block with no language |
| `F05-src-blocks/04-unit-test-case-insensitivity.org` | Unit Test: Case-insensitivity |
| `F05-src-blocks/05-unit-test-src-block-simple-switch.org` | Unit Test: SRC block simple switch |
| `F05-src-blocks/06-unit-test-src-block-switch-with-quoted-argument.org` | Unit Test: SRC block switch with quoted argument |
| `F05-src-blocks/07-unit-test-src-block-header-argument.org` | Unit Test: SRC block header argument |
| `F05-src-blocks/08-unit-test-src-block-switch-with-quoted-argument-mix-with-hea.org` | Unit Test: SRC block switch with quoted argument mix with header argument |
| `F05-src-blocks/09-show-case-scope-assertions-for-source-blocks.org` | Show Case - scope assertions for source blocks |
| `F05-src-blocks/10-unit-test-src-block-switch-with-quoted-argument-mix-with-hea.org` | Unit Test: SRC block switch with quoted argument mix with header argument different order |
| `F05-src-blocks/11-unit-test-src-block-parameter-with-quoted-value.org` | Unit Test: SRC block parameter with quoted value |
| `F06-customized-blocks/01-unit-test-basic-customized-block-no-args.org` | Unit Test: Basic customized block (no args) |
| `F06-customized-blocks/02-unit-test-case-insensitivity-no-args.org` | Unit Test: Case-insensitivity (no args) |
| `F06-customized-blocks/03-unit-test-customized-block-with-arguments.org` | Unit Test: Customized block with arguments |
| `F06-customized-blocks/04-unit-test-customized-block-parameter-with-quoted-value.org` | Unit Test: Customized block parameter with quoted value |
| `F06-customized-blocks/05-show-case-scope-assertions-for-customized-blocks.org` | Show Case - scope assertions for customized blocks |
| `F07-dynamic-blocks/01-simple-clocktable-block-with-content.org` | Simple clocktable block with content |
| `F07-dynamic-blocks/02-agenda-block-with-content-and-parameters.org` | Agenda block with content and parameters |
| `F07-dynamic-blocks/03-indented-columnview-block-with-content.org` | Indented columnview block with content |
| `F07-dynamic-blocks/04-block-with-no-parameters-and-no-content.org` | Block with no parameters and no content |
| `F07-dynamic-blocks/05-case-insensitivity-test.org` | Case-insensitivity test |
| `F07-dynamic-blocks/06-malformed-begin-line-should-not-match.org` | Malformed BEGIN line should not match |
| `F07-dynamic-blocks/07-malformed-end-line-should-not-match.org` | Malformed END line should not match |
| `F07-dynamic-blocks/08-unit-test-dynamic-block-parameter-with-quoted-value.org` | Unit Test: Dynamic block parameter with quoted value |
| `F07-dynamic-blocks/09-malformed-end-line-with-extra-text-should-not-match.org` | Malformed END line with extra text should not match |
| `F07-dynamic-blocks/10-parameter-with-no-value.org` | Parameter with no value |
| `F07-dynamic-blocks/11-show-case-scope-assertions-for-dynamic-blocks.org` | Show Case - scope assertions for dynamic blocks |
| `F08-keywords/01-simple-keyword.org` | Simple keyword |
| `F08-keywords/02-author-keyword.org` | Author keyword |
| `F08-keywords/03-options-keyword.org` | Options keyword |
| `F08-keywords/04-setupfile-keyword.org` | Setupfile keyword |
| `F08-keywords/05-todo-keyword.org` | TODO keyword |
| `F08-keywords/06-date-keyword.org` | Date keyword |
| `F08-keywords/07-email-keyword.org` | Email keyword |
| `F08-keywords/08-description-keyword.org` | Description keyword |
| `F08-keywords/09-keywords-keyword.org` | Keywords keyword |
| `F08-keywords/10-language-keyword.org` | Language keyword |
| `F08-keywords/11-property-keyword.org` | Property keyword |
| `F08-keywords/12-filetags-keyword.org` | Filetags keyword |
| `F08-keywords/13-startup-keyword.org` | Startup keyword |
| `F08-keywords/14-seq-todo-keyword.org` | Seq_todo keyword |
| `F08-keywords/15-archive-keyword.org` | Archive keyword |
| `F08-keywords/16-category-keyword.org` | Category keyword |
| `F08-keywords/17-priorities-keyword.org` | Priorities keyword |
| `F08-keywords/18-tags-keyword.org` | Tags keyword |
| `F08-keywords/19-export-file-name-keyword.org` | Export_file_name keyword |
| `F08-keywords/20-html-head-keyword.org` | Html_head keyword |
| `F08-keywords/21-latex-header-keyword.org` | Latex_header keyword |
| `F08-keywords/22-custom-key-keyword.org` | Custom_key keyword |
| `F08-keywords/23-invalid-keyword-without-colon.org` | Invalid keyword without colon |
| `F08-keywords/24-show-case-scope-assertions-for-keywords.org` | Show Case - scope assertions for keywords |
| `F08-keywords/25-overwritten-title.org` | Overwritten title |
| `F09-drawers/01-standard-properties-drawer-should-not-match-generic-drawer-r.org` | Standard PROPERTIES drawer should not match generic drawer regex |
| `F09-drawers/02-logbook-drawer.org` | LOGBOOK drawer |
| `F09-drawers/03-custom-drawer.org` | Custom drawer |
| `F09-drawers/04-drawer-with-mixed-case-name.org` | Drawer with mixed case name |
| `F09-drawers/05-drawer-with-whitespace-and-indentation.org` | Drawer with whitespace and indentation |
| `F09-drawers/06-drawer-with-special-characters-and-multiline-content.org` | Drawer with special characters and multiline content |
| `F09-drawers/07-drawer-with-empty-content.org` | Drawer with empty content |
| `F09-drawers/08-drawer-not-closed.org` | Drawer not closed |
| `F09-drawers/09-show-case-scope-assertions-for-drawers-generic.org` | Show Case - scope assertions for drawers (generic) |
| `F09-drawers/10-drawer-with-block-inside-should-not-match-generic.org` | Drawer with block inside should not match generic |
| `F09-drawers/11-drawer-with-headline-inside.org` | Drawer with headline inside |
| `F10-planning-lines/01-simple-scheduled-planning-line.org` | Simple SCHEDULED planning line |
| `F10-planning-lines/02-simple-deadline-planning-line.org` | Simple DEADLINE planning line |
| `F10-planning-lines/03-simple-closed-planning-line.org` | Simple CLOSED planning line |
| `F10-planning-lines/04-planning-line-with-repeater.org` | Planning line with repeater |
| `F10-planning-lines/05-planning-line-with-range.org` | Planning line with range |
| `F10-planning-lines/06-planning-line-with-inactive-timestamp.org` | Planning line with inactive timestamp |
| `F10-planning-lines/07-planning-line-with-different-case.org` | Planning line with different case |
| `F10-planning-lines/08-planning-line-with-multiple-spaces.org` | Planning line with multiple spaces |
| `F10-planning-lines/09-planning-line-with-no-space-after-colon.org` | Planning line with no space after colon |
| `F10-planning-lines/10-planning-line-with-text-after.org` | Planning line with text after |
| `F10-planning-lines/11-show-case-scope-assertions-for-planning-lines.org` | Show Case - scope assertions for planning lines |
| `F10-planning-lines/12-planning-line-with-text-before.org` | Planning line with text before |
| `F10-planning-lines/13-planning-line-with-no-timestamp.org` | Planning line with no timestamp |
| `F10-planning-lines/14-planning-line-with-invalid-timestamp.org` | Planning line with invalid timestamp |
| `F10-planning-lines/15-planning-line-with-multiple-timestamps.org` | Planning line with multiple timestamps |
| `F11-timestamps/01-active-timestamp.org` | Active timestamp |
| `F11-timestamps/02-inactive-timestamp.org` | Inactive timestamp |
| `F11-timestamps/03-active-timestamp-with-time.org` | Active timestamp with time |
| `F11-timestamps/04-active-timestamp-with-time-range.org` | Active timestamp with time range |
| `F11-timestamps/05-active-timestamp-with-date-range.org` | Active timestamp with date range |
| `F11-timestamps/06-inactive-timestamp-with-date-range.org` | Inactive timestamp with date range |
| `F11-timestamps/07-active-timestamp-with-repeater.org` | Active timestamp with repeater |
| `F11-timestamps/08-active-timestamp-with-advanced-repeater.org` | Active timestamp with advanced repeater |
| `F11-timestamps/09-active-timestamp-with-warning-period.org` | Active timestamp with warning period |
| `F11-timestamps/10-incomplete-timestamp-1.org` | Incomplete timestamp 1 |
| `F11-timestamps/11-incomplete-timestamp-2.org` | Incomplete timestamp 2 |
| `F11-timestamps/12-incomplete-timestamp-3.org` | Incomplete timestamp 3 |
| `F11-timestamps/13-timestamp-with-no-space-after.org` | Timestamp with no space after |
| `F11-timestamps/14-timestamp-with-special-symbols-after.org` | Timestamp with special symbols after |
| `F11-timestamps/15-active-timestamp-date-only.org` | Active timestamp (date only) |
| `F11-timestamps/16-active-timestamp-with-timezone.org` | Active timestamp with timezone |
| `F11-timestamps/17-timestamp-scope-assertions.org` | Timestamp scope assertions |
| `F12-properties/01-a-full-multi-line-properties-drawer.org` | A full, multi-line properties drawer |
| `F12-properties/02-a-property-key-and-value.org` | A property key and value |
| `F12-properties/03-a-property-with-a-numeric-value.org` | A property with a numeric value |
| `F12-properties/04-a-property-with-an-empty-value.org` | A property with an empty value |
| `F12-properties/05-a-property-with-a-value-containing-spaces.org` | A property with a value containing spaces |
| `F12-properties/06-a-property-key-with-a-hyphen.org` | A property key with a hyphen |
| `F12-properties/07-a-property-key-with-a-plus-sign.org` | A property key with a plus sign |
| `F12-properties/08-a-property-value-with-leading-and-trailing-spaces.org` | A property value with leading and trailing spaces |
| `F12-properties/09-malformed-property-key-with-space.org` | Malformed property key with space |
| `F12-properties/10-malformed-property-line-missing-starting-colon.org` | Malformed property line missing starting colon |
| `F12-properties/11-property-with-no-space-between-key-and-value.org` | Property with no space between key and value |
| `F12-properties/12-case-insensitive-properties-drawer.org` | Case-insensitive properties drawer |
| `F12-properties/13-property-key-with-underscore.org` | Property key with underscore |
| `F12-properties/14-properties-drawer-not-under-a-headline.org` | Properties drawer not under a headline |
| `F12-properties/15-show-case-scope-assertions-for-properties-drawer.org` | Show Case - scope assertions for properties drawer |
| `F13-links/01-standard-external-link-with-description.org` | Standard external link with description |
| `F13-links/02-external-link-without-description.org` | External link without description |
| `F13-links/03-internal-link-to-a-headline.org` | Internal link to a headline |
| `F13-links/04-file-link-with-description.org` | File link with description |
| `F13-links/05-link-abbreviation-definition.org` | Link abbreviation definition |
| `F13-links/06-link-using-an-abbreviation.org` | Link using an abbreviation |
| `F13-links/07-malformed-link-with-extra-brackets.org` | Malformed link with extra brackets |
| `F13-links/08-plain-url-in-text-should-not-match-bracketed-link-regex.org` | Plain URL in text should not match bracketed link regex |
| `F13-links/09-plain-url-is-auto-linked.org` | Plain URL is auto-linked |
| `F13-links/10-angle-bracket-link.org` | Angle bracket link |
| `F13-links/11-internal-link-to-a-custom-id.org` | Internal link to a custom ID |
| `F13-links/12-image-file-link.org` | Image file link |
| `F14-inline-markup/01-bold-showcase.org` | Bold: Showcase |
| `F14-inline-markup/02-bold-single-character.org` | Bold: Single character |
| `F14-inline-markup/03-bold-nested-italic.org` | Bold: Nested Italic |
| `F14-inline-markup/04-bold-invalid-no-flanking-space.org` | Bold: Invalid no flanking space |
| `F14-inline-markup/05-bold-invalid-space-after-opening-marker.org` | Bold: Invalid space after opening marker |
| `F14-inline-markup/06-bold-invalid-space-before-closing-marker.org` | Bold: Invalid space before closing marker |
| `F14-inline-markup/07-italic-showcase.org` | Italic: Showcase |
| `F14-inline-markup/08-italic-nested-bold.org` | Italic: Nested Bold |
| `F14-inline-markup/09-underline-showcase.org` | Underline: Showcase |
| `F14-inline-markup/10-strike-through-showcase.org` | Strike through: Showcase |
| `F14-inline-markup/11-code-showcase.org` | Code: Showcase |
| `F14-inline-markup/12-code-no-nesting.org` | Code: No nesting |
| `F14-inline-markup/13-verbatim-showcase.org` | Verbatim: Showcase |
| `F14-inline-markup/14-f18-inline-markup-contexts.org` | F18: Inline Markup - Contexts |
| `F14-inline-markup/15-f19-inline-markup-nesting.org` | F19: Inline Markup - Nesting |
| `F14-inline-markup/16-markup-followed-by-punctuation.org` | Markup followed by punctuation |
| `F14-inline-markup/17-negative-test-for-url-like-text.org` | Negative test for URL-like text |
| `F14-inline-markup/18-negative-test-for-path-like-text.org` | Negative test for path-like text |
| `F14-inline-markup/19-mismatched-markup-markers.org` | Mismatched markup markers |
| `F15-footnotes/01-basic-footnote-reference.org` | Basic footnote reference |
| `F15-footnotes/02-footnote-definition-single-line.org` | Footnote definition (single-line) |
| `F15-footnotes/03-footnote-definition-second-example.org` | Footnote definition (second example) |
| `F15-footnotes/04-inline-footnote-definition-inline-def-style.org` | Inline footnote definition (inline-def style) |
| `F15-footnotes/05-multiple-references-to-same-footnote-first.org` | Multiple references to same footnote (first) |
| `F15-footnotes/06-multiple-references-to-same-footnote-second.org` | Multiple references to same footnote (second) |
| `F15-footnotes/07-footnote-in-headline.org` | Footnote in headline |
| `F15-footnotes/08-footnote-in-list.org` | Footnote in list |
| `F15-footnotes/09-footnote-in-table.org` | Footnote in table |
| `F15-footnotes/10-footnote-in-property-drawer.org` | Footnote in property drawer |
| `F15-footnotes/11-footnote-in-comment-should-still-be-recognized.org` | Footnote in comment (should still be recognized) |
| `F15-footnotes/12-footnote-with-inline-markup.org` | Footnote with inline markup |
| `F15-footnotes/13-nested-footnote-edge-case.org` | Nested footnote (edge case) |
| `F15-footnotes/14-footnote-with-empty-definition-reference-only.org` | Footnote with empty definition (reference only) |
| `F15-footnotes/15-footnote-with-missing-label-error.org` | Footnote with missing label (error) |
| `F15-footnotes/16-footnote-with-missing-brackets-error.org` | Footnote with missing brackets (error) |
| `F15-footnotes/17-footnote-with-tag-context.org` | Footnote with tag context |
| `F15-footnotes/18-footnote-in-todo-headline.org` | Footnote in todo headline |
| `F15-footnotes/19-footnote-in-drawer.org` | Footnote in drawer |
| `F15-footnotes/20-footnote-in-block-multi-line-region-scope-test.org` | Footnote in block (multi-line region) — scope test |
| `F15-footnotes/21-footnote-in-plain-text.org` | Footnote in plain text |
| `F15-footnotes/22-consecutive-footnote-definitions-adjacent-lines.org` | Consecutive footnote definitions (adjacent lines) |
| `F15-footnotes/23-multi-line-footnote-definition.org` | Multi-line footnote definition |
| `F15-footnotes/24-anonymous-footnote-reference.org` | Anonymous footnote reference |
| `F15-footnotes/25-footnote-definition-with-deferred-content.org` | Footnote definition with deferred content |
| `F16-macros/01-simple-inline-macro-usage.org` | Simple inline macro usage |
| `F16-macros/02-parameterized-inline-macro.org` | Parameterized inline macro |
| `F16-macros/03-unterminated-macro-should-not-match.org` | Unterminated macro should not match |
| `F16-macros/04-macro-definition-line.org` | Macro definition line |
| `F16-macros/05-macro-usage-inline.org` | Macro usage inline |
| `F16-macros/06-basic-macro-expansion-usage-lines.org` | Basic macro expansion (usage lines) |
| `F16-macros/07-nested-macro-expansion-usage.org` | Nested macro expansion (usage) |
| `F16-macros/08-multi-parameter-macro.org` | Multi-parameter macro |
| `F16-macros/09-macro-in-headline.org` | Macro in headline |
| `F16-macros/10-macro-in-list.org` | Macro in list |
| `F16-macros/11-macro-in-table-row.org` | Macro in table row |
| `F16-macros/12-macro-in-property-drawer.org` | Macro in property drawer |
| `F16-macros/13-macro-in-comment.org` | Macro in comment |
| `F16-macros/14-macro-with-inline-markup.org` | Macro with inline markup |
| `F16-macros/15-macro-with-footnote-usage.org` | Macro with footnote usage |
| `F16-macros/16-macro-with-latex.org` | Macro with LaTeX |
| `F16-macros/17-macro-with-tags-indented.org` | Macro with tags (indented) |
| `F16-macros/18-macro-with-priority-and-todo.org` | Macro with priority and todo |
| `F16-macros/19-macro-in-log-drawer.org` | Macro in log/drawer |
| `F16-macros/20-macro-in-block.org` | Macro in block |
| `F16-macros/21-macro-in-plain-text.org` | Macro in plain text |
| `F16-macros/22-macro-with-emoji-and-multilingual.org` | Macro with emoji and multilingual |
| `F16-macros/23-edge-cases-missing-or-malformed.org` | Edge cases: missing or malformed |
| `F16-macros/24-case-insensitive-macro-definition.org` | Case-insensitive macro definition |
| `F16-macros/25-show-case-scope-assertions-for-inline-macros.org` | Show Case - scope assertions for inline macros |
| `F17-inline-latex/01-simple-inline-math.org` | Simple inline math |
| `F17-inline-latex/02-inline-parentheses-math.org` | Inline parentheses math |
| `F17-inline-latex/03-display-math.org` | Display math |
| `F17-inline-latex/04-headline-with-inline-latex.org` | Headline with inline LaTeX |
| `F17-inline-latex/05-list-item-with-latex.org` | List item with LaTeX |
| `F17-inline-latex/06-table-cell-with-latex.org` | Table cell with LaTeX |
| `F17-inline-latex/07-comment-with-latex.org` | Comment with LaTeX |
| `F17-inline-latex/08-inline-mixed-with-markup.org` | Inline mixed with markup |
| `F17-inline-latex/09-multiple-inline-maths-on-one-line.org` | Multiple inline maths on one line |
| `F17-inline-latex/10-nested-subscripts-and-superscripts.org` | Nested subscripts and superscripts |
| `F17-inline-latex/11-unclosed-latex-should-not-match.org` | Unclosed LaTeX should not match |
| `F17-inline-latex/12-multilingual-with-latex.org` | Multilingual with LaTeX |
| `F17-inline-latex/13-display-math-with-double-dollar-signs.org` | Display math with double dollar signs |
| `F17-inline-latex/14-latex-environment-equation.org` | LaTeX environment (equation) |
| `F17-inline-latex/15-empty-latex-fragments.org` | Empty LaTeX fragments |
| `F18-tables/01-table-simple-table-tblfm.org` | Table - simple table + TBLFM |
| `F18-tables/02-table-alignment-and-empty-cells.org` | Table - alignment and empty cells |
| `F18-tables/03-table-inline-markup-inside-cells.org` | Table - inline markup inside cells |
| `F18-tables/04-table-header-footer-and-caption-attributes.org` | Table - header/footer and caption/attributes |
| `F18-tables/05-table-nested-table-as-cell-content.org` | Table - nested table as cell content |
| `F18-tables/06-table-inline-markup-edgecases.org` | Table - inline markup edgecases |
| `F18-tables/07-table-empty-cells-and-special-characters.org` | Table - empty cells and special characters |
| `F18-tables/08-table-links-tags-and-emoji-inside-cells.org` | Table - links, tags, and emoji inside cells |
| `F18-tables/09-table-column-width-and-alignment-cookies.org` | Table - column width and alignment cookies |
| `F18-tables/10-table-column-groups-row.org` | Table - column groups row |
| `F18-tables/11-table-radio-table-with-orgtbl-and-formula.org` | Table - radio table with ORGTBL and formula |
| `F18-tables/12-table-multi-row-header.org` | Table - multi-row header |
| `F18-tables/13-table-multiple-tblfm-lines-edge-cases.org` | Table - multiple TBLFM lines (edge cases) |
| `F18-tables/14-table-header-and-footer-totals.org` | Table - header and footer totals |
| `F18-tables/15-table-absolute-relative-references-in-tblfm.org` | Table - absolute/relative references in TBLFM |
| `F18-tables/16-table-named-references-and-constants.org` | Table - named references and constants |
| `F18-tables/17-table-remote-references.org` | Table - remote references |
| `F18-tables/18-table-range-references-and-vector-functions.org` | Table - range references and vector functions |
| `F18-tables/19-table-field-column-range-formulas.org` | Table - field/column/range formulas |
| `F18-tables/20-table-anchor-references-hline-anchors.org` | Table - anchor references (hline anchors) |
| `F18-tables/21-table-empty-fields-and-error-handling.org` | Table - empty fields and error handling |
| `F18-tables/22-table-emacs-lisp-formula.org` | Table - Emacs Lisp formula |
| `F18-tables/23-table-formula-debugging-divide-by-zero.org` | Table - formula debugging divide by zero |
| `F18-tables/24-table-without-a-header-separator.org` | Table without a header separator |
| `F18-tables/25-show-case-scope-assertions-for-table-cell-punctuation.org` | Show Case - scope assertions for table cell punctuation |
| `F19-comments/01-line-comment.org` | Line comment |
| `F19-comments/02-comment-block-begin-comment.org` | Comment block (BEGIN_COMMENT) |
| `F19-comments/03-commented-subtree-headline.org` | Commented subtree headline |
| `F19-comments/04-non-commented-commented-headline-should-not-be-treated-as-co.org` | Non-commented 'COMMENTED' headline (should not be treated as comment) |
| `F19-comments/05-comment-in-a-list.org` | Comment in a list |
| `F19-comments/06-comment-in-a-table.org` | Comment in a table |
| `F19-comments/07-not-a-comment-no-space-after.org` | Not a comment (no space after #) |
| `F19-comments/08-case-insensitive-comment-block.org` | Case-insensitive comment block |
| `F19-comments/09-inline-markup-inside-a-line-comment.org` | Inline markup inside a line comment |
| `F19-comments/10-empty-comment-block.org` | Empty comment block |
| `F20-include/01-simple-include-with-quoted-path.org` | Simple include with quoted path |
| `F20-include/02-include-with-options-lines.org` | Include with options (:lines) |
| `F20-include/03-include-with-minlevel-option.org` | Include with minlevel option |
| `F20-include/04-include-with-example-and-only-contents.org` | Include with example and only-contents |
| `F20-include/05-include-with-comments-option.org` | Include with comments option |
| `F20-include/06-include-after-headline.org` | Include after headline |
| `F20-include/07-include-inside-list-item.org` | Include inside list item |
| `F20-include/08-include-inside-table-cell.org` | Include inside table cell |
| `F20-include/09-include-inside-comment-should-be-treated-as-comment-content.org` | Include inside comment should be treated as comment content |
| `F20-include/10-malformed-include-should-not-match-begin-regex.org` | Malformed include should not match begin regex |
| `F20-include/11-empty-quoted-include-is-valid-matches-begin-regex.org` | Empty quoted include is valid (matches begin regex) |
| `F20-include/12-include-with-bare-and-single-quoted-paths.org` | Include with bare and single-quoted paths |
| `F20-include/13-case-insensitive-include-keyword.org` | Case-insensitive INCLUDE keyword |
| `F20-include/14-include-with-extra-whitespace.org` | Include with extra whitespace |
| `F20-include/15-show-case-scope-assertions-for-include.org` | Show Case - scope assertions for INCLUDE |
| `F21-archive-subtree/01-headline-with-archive-tag.org` | Headline with ARCHIVE tag |
| `F21-archive-subtree/02-comment-headline-with-archive-tag.org` | COMMENT headline with ARCHIVE tag |
| `F21-archive-subtree/03-archive-tag-is-not-the-last-tag.org` | ARCHIVE tag is not the last tag |
| `F21-archive-subtree/04-case-insensitivity-of-archive-tag.org` | Case-insensitivity of ARCHIVE tag |
| `F21-archive-subtree/05-archived-headline-with-priority.org` | Archived headline with priority |
| `F21-archive-subtree/06-non-archived-headline-with-archive-in-title.org` | Non-archived headline with "archive" in title |
| `F22-preview/01-headline-with-all-elements.org` | Headline with all elements |
| `F22-preview/02-paragraph-with-links-timestamps-and-math.org` | Paragraph with links timestamps and math |
| `F22-preview/03-image-links-render-with-markdown-image-syntax.org` | Image links render with Markdown image syntax |
| `F22-preview/04-source-block-with-language.org` | Source block with language |
| `F22-preview/05-quote-block-with-comment-and-drawer.org` | Quote block with comment and drawer |
| `F22-preview/06-table-conversion.org` | Table conversion |
| `F22-preview/07-list-with-checkbox-and-nested-items.org` | List with checkbox and nested items |
| `F22-preview/08-headline-levels-with-section-content.org` | Headline levels with section content |
| `F22-preview/09-footnote-reference-and-definition.org` | Footnote reference and definition |
| `F22-preview/10-horizontal-rule.org` | Horizontal rule |
| `F22-preview/11-title-directive-and-planning-line.org` | Title directive and planning line |
| `F22-preview/12-dynamic-block.org` | Dynamic block |
| `F23-preview-edge-cases/01-full-emphasis-set-and-sub-superscripts.org` | Full emphasis set and sub-superscripts |
| `F23-preview-edge-cases/02-inactive-timestamps-ranges-escapes-and-macros.org` | Inactive timestamps ranges escapes and macros |
| `F23-preview-edge-cases/03-deep-headline-levels-are-clamped-to-six.org` | Deep headline levels are clamped to six |
| `F23-preview-edge-cases/04-customized-block-keeps-content.org` | Customized block keeps content |
| `F23-preview-edge-cases/05-center-block.org` | Center block |
| `F23-preview-edge-cases/06-verse-block-preserves-line-breaks.org` | Verse block preserves line breaks |
| `F23-preview-edge-cases/07-ordered-list-and-description-item.org` | Ordered list and description item |
| `F23-preview-edge-cases/08-multi-line-paragraph-wraps-softly.org` | Multi-line paragraph wraps softly |
| `F23-preview-edge-cases/09-angle-links-pass-through.org` | Angle links pass through |
| `F24-preview-image/01-whole-file.org` | whole file |
| `IT01-multilingual-fixture/01-whole-file.org` | whole file |
| `IT02-malformed-syntax/01-whole-file.org` | whole file |
| `S01-top-level-structure/01-comprehensive-structure-test-with-transitions-and-edge-cases.org` | Comprehensive structure test with transitions and edge cases |
| `S02-markers-minimap/01-whole-file.org` | whole file |

Total: 349 inputs from 28 files.
