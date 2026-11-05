# Design Quality with Agent Skills

> Research date: 2026-11-02.
>
> Scope: why a capable design skill can still produce a screen that feels
> like a generic kit, whether the base model or the existing project is to
> blame, and what OrgDown should change. This is an evidence note, not a new
> component catalogue.
>
> Companion documents:
> [`taste-user-feedback.md`](taste-user-feedback.md),
> [`outline-patterns.md`](outline-patterns.md), and
> [`../design/visual-thesis.md`](../design/visual-thesis.md).

## 1. Short answer

There is no evidence in this repository that DeepSeek caused the result. The
current Codex session is a GPT-5 run, and OrgDown's runtime intelligence is not
a built-in DeepSeek client: it drives the user's own local agents
(`docs/architecture/ADRs/0008-local-agents-for-intelligence.md`). A different
model can change a result, but blaming a model without a controlled comparison
would be a guess, not a finding.

The stronger explanation is:

1. A design skill supplies instructions, references, scripts and review
   questions. It does not supply this product's visual thesis.
2. A visual thesis is not a token palette or a component set. It is a decision
   about what the product should make visible before anything else.
3. A large existing project supplies consistency and precedent, but also
   inertia. New work tends to inherit the average of what is already there.
4. Current multimodal models can judge some aesthetic properties, but the
   reviewed benchmark studies show a gap between recognising a problem and
   repairing it.
5. The missing acceptance loop is screenshot critique with explicit product
   goals, followed by executable checks for the parts that can be measured.

The result is not "the model has no taste" or "the project is too large". It is
more precise: **the project had a design system, but not yet a memorable face;
and the agent had checks, but not a product-specific critique loop.**

## 2. Evidence standard

This note separates three kinds of statement:

| Label | Meaning |
| :--- | :--- |
| **Source fact** | The cited author or organisation wrote it. References use the IDs in [`references.md`](references.md). |
| **Project measurement** | OrgDown's probes or screenshots measured the running application. The command or artifact is named. |
| **Project inference** | A decision or explanation we draw from the two above. It is not presented as a universal law. |

User reports in GitHub issues are treated as existence proofs, not prevalence
estimates. A paper about another UI domain is treated as a constraint on what
to test, not as proof that the same defect exists in OrgDown.

## 3. What a skill does, and what it cannot do

### 3.1 A skill is an instruction package

The official Codex documentation describes a skill as a directory that can hold
instructions, references and scripts, loaded when relevant (R150). That is a
procedure and a context package. It is not a model fine-tuned on this product,
and it cannot choose the product's hierarchy for us.

`taste-skill` itself is unusually explicit about the limits of a generic
pattern. Its app-screen chapter says a generated dashboard is "the average of
every dashboard template", and that "nothing in it is wrong and none of it was
decided" (R133). Its first blind round found that clean, quiet, correct screens
lost to richer screens because the first screen was thin, the product was
missing, restraint hid meaning, and there was nothing to do. The judges'
summary was: **"a well-applied kit, not a product with its own identity"**
(R133).

That is close to the failure mode the user is describing. The skill can remove
obvious bad moves. It cannot decide which move belongs to OrgDown.

### 3.2 A design system creates consistency, not automatically identity

Nielsen Norman Group defines a design system as standards for managing design
at scale with reusable components and patterns. Its benefits are speed,
reduced redundancy, a shared language and visual consistency; its costs include
maintenance, onboarding and the need for explicit usage instructions (R155).

This is the correct way to understand OrgDown's large design system. It makes
the routes coherent. It does not, by itself, create a distinctive product
gesture. A system can make every screen agree while making none of them
memorable.

### 3.3 Contextual preference is part of the problem

`AesthetiQ` (CVPR 2025) argues that layout models often treat layout as a
prediction task without understanding contextual aesthetic requirements, and
that aesthetic-aware preference alignment is needed to move toward human
preferences (R153). The useful lesson is not "copy this training method". It is
that aesthetic quality is contextual: the same spacing and colour can be
correct in one product and anonymous in another.

## 4. Is the base model the cause?

### 4.1 The model is a real variable

The `AUV-Bench` preprint evaluates 12 multimodal models on 1,395 executable web
interfaces across aesthetic scoring, diagnosis, repair and text-to-UI
generation. It reports that exact diagnosis-chain success peaks at 24.7%, and
that correct judgement and successful repair do not consistently coincide; the
authors call this the **Judgment-Action Gap** (R151). This is currently an arXiv
preprint, not a peer-reviewed venue paper.

`Design2Code` evaluates screenshot-to-code generation on 484 real webpages. It
reports that models mostly lag in recalling visual elements and generating
correct layout designs (R152).

These results support a limited claim: model choice can affect visual output,
and current models are not reliable art directors. They do not establish that
DeepSeek is the cause of OrgDown's particular screens.

### 4.2 The model is not a sufficient explanation

Three facts prevent a simple "wrong model" diagnosis:

* The present Codex run is GPT-5, not DeepSeek. The project's runtime AI also
  calls local agents rather than a built-in model endpoint
  (`ADR-0008`).
* `AUV-Bench` finds the judgement-action gap across a set of models, not in one
  vendor's model alone (R151).
* OrgDown's newest screens have passed the project's measurable layout and type
  checks. The remaining complaint is compositional: what is largest, what is
  first, what the product makes visible. That is not a property a larger model
  can certify by itself.

A fair model comparison would keep the brief, screenshots, tools and acceptance
criteria fixed, then compare outputs blind. No such experiment exists in this
repository, so the honest conclusion is **unproven**, not **innocent** or
**guilty**.

### 4.3 Aesthetics can hide usability problems

The aesthetic-usability effect is the tendency for people to perceive more
attractive products as more usable. NN/g notes that it can make users forgive
minor usability problems and can also mask those problems in usability tests
(R163). The original empirical work includes Kurosu and Kashimura's apparent
usability study (R165) and Tractinsky, Katz and Ikar's "What is beautiful is
usable" (R164).

This cuts both ways:

* A beautiful screen is not automatically usable.
* A usable screen is not automatically beautiful.
* A design review must inspect both the render and the task, not just ask
  whether the screen "feels better".

## 5. Is the existing project the cause?

### 5.1 What the project contributes

OrgDown has a deep local design history: hundreds of ADRs, a token source of
truth, Storybook stories and a growing probe suite. This is valuable because it
prevents every agent from inventing a new spacing system. It is also a strong
prior: the next screen starts from the previous screen's shapes, names and
surface roles.

NN/g's design-system analysis names both sides. A system creates a unified
language and consistency, but it is not a one-and-done solution; it needs
maintenance, explicit instructions and ongoing stewardship, or it is applied
inconsistently (R155).

There is also a stronger, separate line of evidence about precedent. Jansson and
Smith's experiments introduced the term **design fixation** for the way prior
examples and concepts constrain exploration (R166), and Chrysikou and Weisberg
found fixation effects from pictorial examples in a design problem-solving task
(R167). A narrower analogy appears in language-model research: the
peer-reviewed *The Price of Format* reports that structured templates can make
open-ended outputs semantically more similar, that this survives higher
temperature sampling, and that structural tokens constrain the output space
(R168). Two recent preprints extend the same hypothesis to generative design
(R169) and web "vibe coding" (R170), but neither is peer-reviewed and neither
studies OrgDown. They are mechanism evidence and a reason to test, not proof of
this repository's cause.

**Project inference:** the existing project does not "pollute" the UI with
random pixels. It supplies a coherent but neutral default. The interference is
path dependence: a new idea must be stronger than the accumulated average of
the old ones. A product face can be designed away by a hundred individually
reasonable component decisions. Likewise, a detailed generic skill plus a
nearby screen and a reference image can turn "design this product" into
"reproduce the most available precedent". More rules are not the remedy. The
remedy is to state the one product relationship, deliberately generate
different compositions before convergence, and critique the screenshot against
that relationship.

### 5.2 What the screenshots show

The capture set under `.tmp/redesign/visual-thesis/` shows the current document
at desktop, Mac-like width and phone width. The current visual relationships
are coherent:

* title, first writing line and body share the same rail;
* the outline is navigation in the gutter and does not reflow the document;
* the material margin is connected to the caret paragraph;
* the phone uses a sheet rather than trying to reproduce the desktop margin.

The screenshots still do not look as editorial as the prototype because the
first screen contains several small, equally weighted signals: the document
identity, metadata row, view controls, action cluster, status line and the
material cards. The unique idea — the live line and its material margin — is
present, but it is visually quieter than the surrounding chrome.

This is a design judgement, not a pixel measurement. It is recorded here so a
future change cannot "fix" the problem by adding more decoration.

### 5.3 The last screenshot gate caught a surface defect

The table in the demo document exposed a concrete design-system mismatch. Its
cells had four-sided borders, which turned an Org table into a spreadsheet
grid. A second defect put the copy control over the last header cell. The
corrected table is a document ledger:

* only horizontal hairlines divide rows;
* the header rule is stronger than the body rules;
* the first and last cells align with the document's text axis;
* the copy control has its own row above the table;
* a regression test finds the copy control outside the table.

This is a **project measurement and implementation decision**, not a claim from
the research literature. It matters because it follows the visual thesis: the
table is evidence inside the document, not an application widget with a box
around it. The old render and the corrected render are preserved under
`.tmp/redesign/visual-thesis/` and `.tmp/taste-skill/demo-note-final/`.

The same gate produced two false positives that must not be "fixed" in the
product:

* `heavy-borders` reported `#ffffff` borders. The probe forces the alpha of a
  `rgba(255, 255, 255, 0.06)` border to `1` before calculating contrast
  (`.tmp/taste-skill-source-20261102/skills/taste-skill/scripts/lib/probe.mjs`).
  The rendered border is therefore reported as opaque white even though the
  application draws a faint hairline.
* `covered-text` reported a line hidden behind the compact bottom navigation.
  The application scrolls inside a nested content viewport. At 768px the line
  enters the fixed bar's rectangle during scrolling, but the viewport can
  continue and already allocates
  `--app-compact-bar-clearance`; the line is not permanently unreachable.

These are **project measurements**. They are recorded as tool limitations, not
as permission to ignore a real hit-test failure on a future page.

### 5.4 The title is not the problem any more

The project probes measured the current render:

| Check | Measurement |
| :--- | :--- |
| Phone page-title origins | `33.0–33.0px`, spread `0.0px` |
| Compact/Mac page-title origins | `231.0–231.0px`, spread `0.0px` |
| Desktop page-title origins | `235.0–235.0px`, spread `0.0px` |
| Document title and writing start at 1440px | both `235.0px` |
| Open outline changes writing origin | no |
| Active material group distance from its paragraph | `0px` |
| Declared type pairs that compute | `13/13` |
| Sideways overflow at tested widths | none |

These are project measurements from
`scripts/page-alignment-probe.mjs`, `scripts/type-scale-probe.mjs`,
`scripts/document-margins-probe.mjs`, `scripts/reference-rail-probe.mjs` and
`scripts/visual-rhythm-probe.mjs`. They mean the next review should not start
with another 1px title adjustment.

## 6. What actually creates a product face

Dieter Rams' principles say good design is aesthetic, understandable,
unobtrusive and "as little design as possible" (R160). The last principle is
often misread as emptiness. The same source says aesthetic quality is integral
to usefulness, and that a product should clarify its own structure. Apple's HIG
adds the operational version: align related things, group related things,
order by importance, differentiate controls from content and use progressive
disclosure (R157).

OrgDown's answer is not a new gradient or a decorative illustration. It is the
one relationship the product already owns:

> **The live line and its material margin.**

The caret paragraph is the reading and writing locus. When it has material, the
margin marks that paragraph and draws the material beside it. When it has none,
the margin is absent. This is a semantic relationship, not a viewport effect.
It is recorded in
[`../design/visual-thesis.md`](../design/visual-thesis.md) and implemented by
the caret-owned material rail:

* `ReferenceRail` and `MaterialSheet` use the caret paragraph as their only
  activation source;
* `layoutReferences` and `layoutMaterialGroups` do not return a second active
  item;
* the same semantic relation is tested at desktop, compact and phone widths;
* a paragraph without material produces no active marker.

A distinctive face is not a shape applied to every screen. It is a relationship
that survives real content. The live line is that relationship.

## 7. What still needs work

The following are the highest-value remaining problems, in order:

1. **Make the live-line relation the first visual answer.** The first screen
   should let a stranger see that the line owns the margin before scanning the
   toolbar. This likely means reducing the number of equally weighted actions
   near the title, not adding another panel.
2. **Keep the material group reading as an annotation.** The desktop group now
   uses a 2px spine rather than a second panel, while the phone sheet keeps an
   explicit heading because it has no spatial connector (`ADR-0307`). The next
   review must verify that the material is still legible as evidence at real
   density and that the card borders do not regain visual priority over the
   live line.
3. **Curate the demo's first screen.** Taste Skill's blind-round warning says a
   clean screen loses when the first screen is thin; the opposite failure is
   also real: too many small objects make the main question disappear (R133).
   The sample content should show one question, one finding and one material
   relationship.
4. **Keep explanatory copy out.** This is already a project rule. Rams' test is
   stronger: if the product needs a sentence to explain a control, the control
   or the structure is wrong (R160). Empty states, errors and consequences may
   speak; ordinary working surfaces should not.
5. **Check both appearances and both host contexts.** Apple's layout guidance
   says the same functionality must remain recognizable across size changes,
   while the amount of visible chrome may change (R157). A Mac window with a
   material margin and a phone sheet are not the same composition, but they
   must tell the same semantic story.

## 8. The improvement loop

### 8.1 Before design

Write three lines in the screen brief:

* the one question the screen answers first;
* the one finding or object that should be largest;
* the one product relationship that must remain visible when the screen is
  reduced to a screenshot.

This is the executable form of Taste Skill's "name the screen's one question"
and "one element only this product has" (R133). It also matches NN/g's visual
hierarchy advice: make the most important element largest and reduce competing
signals (R154).

### 8.2 During design

Use the product thesis, not a new style pack:

* content and controls have different faces;
* one filled action per view;
* empty space is allowed only when it carries a relationship;
* an outline is navigation, not a third content column;
* a material group belongs to one paragraph;
* a title is content, not sticky chrome.

Typography follows the declared scale and readable measure. Butterick's
widely used summary recommends 15–25px body text on the web, 120–145% line
spacing and an average line length of 45–90 characters (R162). OrgDown already
uses a project-specific scale because Chinese text, offline fonts and its
editor impose different constraints; the source is a sanity check, not a
replacement for the product's tokens. WCAG's contrast thresholds remain the
accessibility floor: 4.5:1 for normal text and 3:1 for large text (R161).

### 8.3 After design

Use a two-part acceptance process.

**Executable checks** own what can be measured:

* title and body alignment;
* type pair computation;
* reading measure;
* horizontal overflow;
* target size and contrast;
* caret-to-material ownership;
* outline non-reflow;
* focus and sheet behaviour.

**Human critique** owns what cannot be measured:

* what is largest;
* what a stranger notices first;
* whether the screen feels like this product or a generic editor;
* whether the material is evidence beside writing or another card list;
* whether the screen explains itself without prose.

NN/g's critique guidance says a critique must have a clear scope and agreed
objectives, and should be a conversation rather than a stream of commands
(R156). The screenshot loop should therefore name the goal before naming fixes:
"make the live line the first answer", not "add more spacing".

### 8.4 Three rounds, then stop

For each representative route, review:

* `1440x900` desktop;
* `1180x820` compact/Mac-like width;
* `1024x768` compact;
* `390x844` phone;
* light and dark appearance;
* empty, normal and dense content.

Fix the three largest problems, capture again, and repeat at most three times.
Stop when a stranger can name the screen's question, the dominant object and
the product's signature relationship without reading documentation. A fourth
round of local spacing edits is usually evidence that the composition, not the
spacing, is still undecided.

## 9. If we want to test the model hypothesis

Do not change models first. Run this experiment only after the visual thesis and
acceptance criteria are fixed:

1. Use one identical brief and one identical starting commit.
2. Give every model the same screenshots, tokens, component inventory and
   probe suite.
3. Generate three candidate screens per model.
4. Remove model names and randomise the order.
5. Ask designers and non-designers to answer the same four questions: what is
   first, what is the main action, what feels specific to this product, and
   what is hard to use.
6. Run the same executable probes on every candidate.

The result would support a statement about model performance under this brief.
It still would not prove that a model has or lacks taste in general.

## 10. Limitations

* The benchmark studies measure their own tasks, not OrgDown. They establish
  capability gaps and plausible failure modes, not causality in this
  repository.
* Taste Skill's issues are existence proofs. They do not estimate how often the
  skill succeeds or fails across projects.
* The current visual judgement is made from local screenshots at one point in
  time. It should be repeated after every structural change.
* The project has no controlled model comparison, so "DeepSeek caused this" is
  unsupported.
* A passing probe cannot decide whether a screen has a memorable face. That is
  a human design judgement, protected by the visual thesis and the critique
  loop.
* The screenshots must be taken from a known-correct production build before
  they are used as a final release gate. Development-server texture and
  root-relative asset failures can make a visual review lie (R137).
* The current content screenshots use a Vite development server because the
  demo seed is intentionally development-only. A production build with
  `VITE_WORKSPACE_SEED=demo` compiles, but the production workspace provider
  ignores the seed and opens an empty workspace. The screenshots therefore
  prove the rendered design under known demo content; they are not a
  production-build release gate.

## 11. Sources

The IDs below match [`references.md`](references.md).

* R133: `taste-skill` app-screen guidance, including its blind-round finding.
* R137: `taste-skill` issue #179, misleading local-build inspection.
* R150: official Codex skills documentation.
* R151: `AUV-Bench`, aesthetic understanding and generation evaluation.
* R152: `Design2Code`, screenshot-to-code benchmark.
* R153: `AesthetiQ`, aesthetic-aware preference alignment for layout design.
* R154: NN/g, visual hierarchy in UX.
* R155: NN/g, design systems 101.
* R156: NN/g, design critiques.
* R157: Apple Human Interface Guidelines, layout.
* R158: Apple Human Interface Guidelines, sidebars.
* R159: Apple Human Interface Guidelines, typography.
* R160: Dieter Rams, ten principles for good design.
* R161: W3C WCAG 2.2, contrast minimum.
* R162: Butterick's Practical Typography, summary of key rules.
* R163: NN/g, the aesthetic-usability effect.
* R164: Tractinsky, Katz and Ikar, "What is beautiful is usable".
* R165: Kurosu and Kashimura, "Apparent usability vs. inherent usability".
* R166: Jansson and Smith, "Design fixation".
* R167: Chrysikou and Weisberg, "Following the Wrong Footsteps".
* R168: Yun et al., "The Price of Format: Diversity Collapse in LLMs".
* R169: Chen et al., "Understanding Design Fixation in Generative AI" (arXiv
  preprint).
* R170: Shin et al., "Interrogating Design Homogenization in Web Vibe Coding"
  (arXiv preprint).
