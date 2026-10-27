# Product Classics for OrgDown

This note turns a small shelf of product and design books into rules that can
be checked against OrgDown. It is not a book report: the useful question is
what the books change in this product.

## The reading list

| Book | The useful claim | What it changes here |
| :--- | :--- | :--- |
| *Inspired* — Marty Cagan | Product teams should discover the right problem and outcome before shipping output. Discovery and delivery are separate disciplines, and a product manager is responsible for value and feasibility, not just the backlog. | The rail should make the next decision visible. Counts are evidence about the workspace, not the promise the product makes. |
| *Escaping the Build Trap* — Melissa Perri | Shipping more features is not a product strategy. A team needs a clear outcome, a way to measure progress toward it, and the freedom to learn from customers. | Keep capture, organise and review as one loop. A screen should help the user move an idea toward an action or a durable note. |
| *Continuous Discovery Habits* — Teresa Torres | Start with a clear outcome, talk to customers continuously, discover opportunities, and test assumptions in small slices. The opportunity-solution tree keeps work tied to a real need. | Treat the timeline as the raw material and the review as the opportunity queue. Make the path from an entry to a note or task obvious and reversible. |
| *The Design of Everyday Things* — Don Norman | Good design makes things visible, maps controls to functions, gives feedback, uses constraints, and reduces memory load. Ambiguous controls are a design failure, not a user failure. | Keep the primary action close to the surface it acts on. Say what will happen before a write, and keep the control's shape and state consistent. |
| *Don't Make Me Think, Revisited* — Steve Krug | People scan rather than read. Navigation and labels should make the next step self-evident, conventional, and cheap to recover from. | Reduce competing icon controls in the first viewport. Use familiar words for core verbs and leave advanced tools one deliberate step away. |
| *Jobs to Be Done* — Tony Ulwick / Clayton Christensen tradition | People choose a product to make progress in a specific situation. Needs are stable and measurable; products and interfaces are temporary solutions. | Name the user's job in the interface: capture a thought, find it later, decide what to do, turn it into durable knowledge. |

## Principles for OrgDown

1. **Action before output.** The first screen should answer
   "what can I do next?" before it answers "how much have I written?"
   Entries, days and words belong in insights; the next capture, task or review
   belongs in the workspace rail.
2. **One loop, three verbs.** The product's core loop is
   `capture -> organise -> review`. Every primary surface should make one of
   those verbs obvious and offer a low-friction hand-off to the next one.
3. **Progressive disclosure without hiding the job.** Basic actions are named
   and close at hand. Import, export, layout and other file-management tools
   can share an overflow, but capture and search stay explicit.
4. **Say what a control does.** A plus sign that focuses a composer is weaker
   than a labelled `记一条`; an icon-only control needs a title and an
   accessible name. A user should never have to infer which surface a command
   writes to.
5. **Keep the source of truth visible.** Notes and entries are files. The UI
   may offer AI suggestions and derived views, but it should keep the next
   action reversible and leave the written record as the authority.
6. **Measure outcomes, not activity.** Counts are useful diagnostics, but a
   large number is not a user outcome. The useful outcomes for this product are
   captured without friction, found when needed, acted on, and consolidated
   into durable notes.

## Consequences for the current interface

The current design system already has strong foundations: one rail, one
scrollport, grouped surfaces, a visible capture composer, explicit empty
states, keyboard focus rings and touch affordances. The redesign should not
replace those rules.

The highest-leverage change is hierarchy:

* put a small `下一步` action block above the workspace statistics in the rail;
* make `洞察` a compact destination instead of the first visual hero;
* give the timeline's capture control the word `记一条`, while keeping search
  and selection available;
* keep the capture path addressable (`/timeline?compose=1`) so a rail action
  can land on the right surface from any page;
* keep the notes creation field in the first viewport, but make its surrounding
  file tools quieter and their labels more literal.

## Sources

* Marty Cagan, *Inspired: How to Create Tech Products Customers Love*, 3rd
  edition. The product discovery/delivery distinction is the book's core
  operating model; see also the SVPG product operating model notes:
  <https://www.svpg.com/>
* Melissa Perri, *Escaping the Build Trap*. The outcome-versus-output framing
  is the book's central argument; author materials:
  <https://www.melissaperri.com/>
* Teresa Torres, *Continuous Discovery Habits*. The author's book page
  explicitly describes clear outcomes, interviews, opportunity mapping,
  assumption testing and opportunity solution trees:
  <https://www.producttalk.org/continuous-discovery-habits/>
* Don Norman, *The Design of Everyday Things*. The publisher's description
  names visibility, natural relationships, constraints and feedback:
  <https://www.basicbooks.com/titles/don-a-norman/the-design-of-everyday-things/9780465050659/>
* Steve Krug, *Don't Make Me Think, Revisited*. Pearson catalog:
  <https://www.pearson.com/en-us/subject-catalog/p/dont-make-me-think-revisited/P200000003496>
* Tony Ulwick and the Jobs-to-be-Done tradition. Strategyn's public JTBD
  overview states that jobs are stable, desired outcomes are measurable, and
  products should help people complete a job better:
  <https://strategyn.com/jobs-to-be-done/>

