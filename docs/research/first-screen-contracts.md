# First-Screen Contracts Across Knowledge and Work Tools

> Status: research evidence. OrgDown's current start contract is recorded in
> `ADR-0264` on 2026-10-26: restore the active document and position, otherwise
> open **随记**. There is no standalone Today surface.
> Date: 2026-10-25.
> Scope: what products promise on launch and on the first deliberate capture.
> This note does not change application code or the prototype.

## 1. Why expand the sample

The first sample compared note and task products that were close to OrgDown's
current model. That was enough to show that "Today" can mean several different
things, but it was not broad enough to show which alternatives have actually
shipped as stable product contracts.

The expanded sample adds:

* source-scoped notebooks: NotebookLM;
* resume-last-document and library products: OneNote, GoodNotes, Miro;
* mixed home shelves: Notability, Evernote, Notion, Yinxiang;
* capture-first products: flomo, Trilium;
* collaborative workspaces: Yuque, Feishu, AFFiNE, AppFlowy;
* an adjacent category: Supermemory.

These products are not one market and must not be ranked as if they were. They
are useful because each one makes an observable promise about the first screen.

## 2. The four questions

Every product in the table is compared on the same four questions:

1. **Default entry:** what opens when the person launches the product without a
   deep link?
2. **Default destination:** when the person creates something without choosing
   a location, where does it go?
3. **Resume path:** how does the product help the person continue after an
   interruption?
4. **Resurfacing mechanism:** how does old material return to attention?

These questions separate a product contract from a feature list. A product may
have an Inbox without opening on it, or a Today view without making it the home.

## 3. Evidence levels

| Level | Meaning |
| :--- | :--- |
| Verified | The vendor's current documentation or release material states the behavior. |
| Partial | The evidence establishes an adjacent fact, a historical behavior, or a configurable behavior, but not the complete current first-screen contract. |
| Failed | Collection or verification failed; no product conclusion is drawn. |
| Inference | A transferable interpretation made by this project, not a vendor claim. |

Vendor behavior proves that a contract is viable. It does not prove that the
contract is universally desired, that it is the product's most-used path, or
that copying it will improve OrgDown.

## 4. Product comparison

| Product | Promised first-screen job | Default entry | Default destination | Resume and resurfacing | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- |
| OrgDown, accepted contract | Continue interrupted work, otherwise start from the record | Restore the active document and position; otherwise open **随记** | **随记** | Direct document restoration; record search, review and promotion | Product-model decision 3 as revised by `ADR-0264`; implementation still differs in `apps/web/src/pages/HomePage.tsx` |
| Logseq | Enter today's journal and write | Journals page | The current journal page | Linked references and journal chronology | R89, verified official |
| Obsidian | Open today's daily note when the daily-note command is used | Configurable; no universal launch-home claim | The configured daily-note location | Daily notes and backlinks | R88, verified official for daily notes only |
| Day One | See what was recorded on this date | Product-dependent home; Today is a named destination | A new entry on the selected date | On This Day resurfaces prior years | R105, verified official for Today view |
| NotebookLM / Gemini Notebook | Work inside one project's source collection | Not established by the collected help; work is scoped to a notebook | The selected notebook | Sources and generated artifacts are scoped to that notebook | R101, verified official for notebook scope |
| OneNote | Continue the notebook and page last used | Last notebook and page | The current section/page hierarchy | Recent notes, notebook navigation and last-page restoration | R104, verified official |
| GoodNotes | Choose from a library of notebooks | Library View | A notebook chosen from the library | Documents, Favorites, Shared and Trash views | R115, verified official |
| Notability | Start, resume or check the schedule from one shelf | Home screen | A note created from Home | Events, Favorite Notes and Recent Notes | R102, verified official |
| Notion | See pages and tasks that need attention | Workspace/sidebar dependent; Home is a named destination | A page in the current workspace | Home, Inbox notifications and search | R103, verified official for Home's role; no universal launch claim |
| Evernote | Navigate the day from a configurable dashboard | Product-dependent; Home is a named surface | The selected notebook or note | Pinned notes, scratch pads and widgets | R106, verified official for Home |
| Yinxiang | Browse notebooks and notes from a navigator | Notebook/note navigator | The selected notebook, otherwise the default notebook | Shortcuts and the All Notes view | R107, verified official for new-note destination |
| Yuque | Enter teams, knowledge bases and documents from a workbench | Workbench, according to the 2021 official redesign | A chosen knowledge base or document | Pinned knowledge bases, recent documents/resources/topics | R110, partial historical official evidence |
| Feishu | Enter messaging, meetings, calendar and documents from one workspace | Navigation configured by the organization | Depends on the destination the person opens | Navigation and search across workspace surfaces | R111, verified official; default landing varies by administrator |
| AFFiNE | Write, draw and plan in one merged document surface | Not established by the collected material | A document/workspace object | Docs, canvas and tables are hyper-merged | R108, partial positioning evidence |
| Miro | Resume relevant boards and start a canvas | Home | A board or template chosen from Home | Recent, Starred and Browse | R116, verified official |
| AppFlowy | Enter a workspace and create a first page | A workspace opens with a default view | A page in the workspace | Page types and workspace navigation | R109, partial; the default view is not named |
| flomo | Capture a thought without format or classification, then review it | Product-dependent; capture and review are the core loop | A new card/note | Daily review of accumulated notes | R114, verified official for capture/review promises |
| Trilium | Capture first and sort later | Product-dependent; the Inbox is a destination, not proven as the home | The configured Inbox, then today's day note, then top level | Inbox, day notes and search | R113, verified official for destination fallback |
| Supermemory | Give agents durable context across sessions | Agent/developer integration, not a consumer note home | A memory collection or user profile | Retrieval and user profiles | R112, verified official; adjacent infrastructure category |

## 5. Seven first-screen contracts and one adjacent category

### 5.1 Timeline or journal-first

The product opens where time is accumulating. Capture and resurfacing happen on
the same surface. Logseq is the clearest verified example; OrgDown's **随记**
already implements this family.

**Strength:** zero classification before capture; the product's identity is
visible immediately.

**Failure mode:** the stream can feel unfinished and does not decide what to do
next.

### 5.2 Source or project notebook

The product opens or resumes a bounded project context. NotebookLM is the
clearest example: each notebook is a source collection, and information is not
silently shared across notebooks.

**Strength:** evidence and generated work have an explicit boundary.

**Failure mode:** starting work requires choosing a project first; cross-project
connections remain invisible unless the product provides another surface.

### 5.3 Resume-last-document or library shelf

OneNote restores the last notebook and page. GoodNotes returns to a library of
notebooks. Both reduce the cost of re-entry, but they resume different objects:
OneNote resumes work, while GoodNotes resumes selection.

**Strength:** interrupts are cheap; the person does not have to remember where
they were.

**Failure mode:** a stale or accidental last document can reopen indefinitely;
a library can become a large, undifferentiated shelf.

### 5.4 Workspace attention hub

Notion, Evernote and Miro place recent or attention-worthy objects on a home
surface. Notion frames Home as pages and tasks that need attention; Miro
explicitly surfaces recent boards; Evernote provides configurable widgets.

**Strength:** the first screen adapts to current work and gives multiple ways
back into it.

**Failure mode:** the hub becomes a dashboard that competes with the work,
especially when every widget has equal visual weight.

### 5.5 Capture-first quick notes

flomo promises capture without format, layout or classification. Trilium makes
the Inbox the default destination for notes created without a location.

**Strength:** very low startup cost; protects the thought before memory decays.

**Failure mode:** unprocessed material accumulates, and capture alone does not
create a useful next step.

### 5.6 Handwritten notebook or mixed home shelf

Notability combines new-note, recent-note, schedule and study actions on Home.
This is broader than a pure resume surface and narrower than a general
dashboard.

**Strength:** several plausible session starts are visible together.

**Failure mode:** unrelated jobs compete, so the first action is not obvious.

### 5.7 Infinite canvas or workspace

AFFiNE, Miro and AppFlowy foreground a spatial or workspace object rather than
a chronological stream. The evidence supports the existence of the contract,
but not a single universal launch behavior across these products.

**Strength:** spatial relationships and multiple materials can stay visible.

**Failure mode:** the person must choose or reconstruct a container before
doing useful work.

### 5.8 Adjacent infrastructure, not a consumer contract

Supermemory is context and memory infrastructure for agents. It shares the word
"memory" with personal knowledge tools, but it does not promise a human home
surface. It should not be used as evidence for how OrgDown's first screen
should look.

## 6. What the expanded evidence changes

The expanded evidence strengthens four conclusions:

1. **There is no single winning first screen.** Verified products choose
   journals, notebooks, libraries, recent objects, attention hubs, capture
   destinations and canvases.
2. **Default entry and default destination are separate decisions.** Trilium
   can use an Inbox destination without proving the Inbox is the launch screen;
   Notion can expose Home without proving every launch starts there.
3. **Resume and resurfacing are different jobs.** OneNote resumes the last page;
   Day One resurfaces the same date from prior years; Miro surfaces recent
   boards. Combining them is a design choice, not a default.
4. **A first screen becomes harmful when it makes several equal promises.**
   Notability and Evernote show that mixed home shelves can ship, but they also
   show how much product structure is required to keep the choices legible.

The evidence does not establish:

* which contract most people prefer;
* that a product's first screen is its most-used surface;
* that a successful product's home causes its success;
* that one screen should satisfy capture, resume, planning, review and
  reflection at once.

## 7. Transfer to OrgDown

OrgDown already has strong objects for the jobs that matter:

| Job | Existing owner |
| :--- | :--- |
| Preserve what was noticed | 随记 capture |
| Recover something later | 随记 search and 回看 |
| Resume interrupted work | Open-document restoration |
| Turn material into output | 文稿 / workbench and promotion |
| Manage commitments | 待办 and 日历 |
| Reflect and regroup | 回看 · 整理 and 回看 · 发现 |

The expanded evidence does not establish a universal first-screen contract.
OrgDown therefore chooses the smallest contract that returns the person to a
real object without adding a selector:

1. an explicit deep link or query string wins;
2. otherwise, restore the active document and saved position;
3. otherwise, open **随记**;
4. the brand action opens **随记**;
5. quick capture stays available through `⌘N` / `Ctrl+N` and the record's
   capture dock.

A configured home-chat preference may remain an explicit personal override, but
it is not the default and does not create another primary navigation
destination.

The current application source still restores an active document before its
fallback route, but it also still contains separate Review and Insights pages
and HomePage behavior that does not fully match this contract. Those are known
implementation gaps, not competing product decisions.

## 8. Implications for OrgDown

The evidence supports resume-last-document as a mature contract, but it also
shows that a library, attention hub or dashboard is a different product choice.
OrgDown combines only the two starts that add no new navigation layer:

> Restore the work that was open. If there is no work to restore, open the place
> where any new work can begin.

Reflection remains a real job, but it is a deliberate destination rather than a
home-page feed:

* **回看 · 整理** asks what to do with unused material now;
* **回看 · 发现** asks what evidence across time shows a recurrence, connection
  or gap.

Both are readings of the same workspace and neither creates a second store. The
sidebar may show one quiet reflection card, but only when the workspace contains
evidence specific enough to state. The card links to 回看 · 发现 and is absent
when there is no meaningful signal.

This conclusion rejects a standalone Today layer because it would add a third
start surface between restored work and the record without owning a distinct
store, action or job.

## 9. Verification record

| Product | Result | Limitation |
| :--- | :--- | :--- |
| NotebookLM / Gemini Notebook | Verified via official help | Defines notebook scope, not a universal home |
| Day One | Verified via official guide | Defines Today view, not every platform's launch default |
| Notability | Verified via official help | Describes a mixed home screen |
| Notion | Verified via official help | Establishes Home's job, not a universal launch default |
| OneNote | Verified via official Microsoft help | Establishes last-page restoration |
| Evernote | Verified via official product page | Establishes Home's dashboard role |
| Yinxiang | Verified via official Mac guide | Establishes new-note destination and shortcuts |
| AFFiNE | Partial via official README | Positioning only; no launch contract |
| AppFlowy | Partial via official quickstart | Default view exists but is unnamed |
| Yuque | Partial historical via official 2021 redesign | Not proof of the current default landing |
| Feishu | Verified via official help | Navigation varies by tenant configuration |
| Supermemory | Verified via official docs | Adjacent agent infrastructure |
| Trilium | Verified via official docs | Inbox destination, not proven home |
| flomo | Verified via official product/help pages | Capture and review promises |
| GoodNotes | Verified via official help | Library View is established |
| Miro | Verified via official help | Home is the default when no board URL is opened |
| Obsidian | Verified via official help | Daily-note behavior only |
| Logseq | Verified via official help | Journals is the default entry |

No failed source in this expansion changed a conclusion. Sources that returned
404, JavaScript shells or access restrictions are recorded in
`docs/research/references.md`.

## 10. References

The numbered evidence lives in `docs/research/references.md`:

* R88 and R89: Obsidian and Logseq;
* R101-R116: the expanded product set.
