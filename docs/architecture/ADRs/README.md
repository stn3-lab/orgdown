# Architecture Decision Records

Architecture Decision Records (ADRs) capture significant, hard-to-reverse
decisions together with their context and consequences. Each record is
immutable once accepted: a changed decision is recorded as a new ADR that
supersedes the old one.

## Index

| ID | Title | Status |
| :--- | :--- | :--- |
| [0002](0002-data-source-of-truth-and-storage-layering.md) | Data Source of Truth and Storage Layering | Accepted |
| [0003](0003-a-plugin-is-the-users-own-program.md) | A Plugin Is the User's Own Program | Accepted |
| [0004](0004-the-folder-is-the-unit-of-sync.md) | The Folder Is the Unit of Sync | Accepted |
| [0005](0005-the-machines-boundary-is-the-boundary.md) | The Machine's Boundary Is the Boundary | Accepted |
| [0006](0006-editor-parsing-stack.md) | Editor Parsing Stack — Lezer First, Tree-sitter Deferred | Accepted |
| [0007](0007-journal-file-layout.md) | Journal File Layout for the Inbox | Accepted |
| [0008](0008-local-agents-for-intelligence.md) | Silent Intelligence Drives the User's Local Agents | Accepted |
| [0009](0009-ai-conversation-storage.md) | AI Conversation History Lives Beside the Workspace, Not In It | Accepted |
| [0010](0010-a-star-is-not-a-list-bullet.md) | A Star Is Not a List Bullet | Accepted |
| [0011](0011-electron-shell.md) | An Electron Shell, Not a Second Application | Accepted |
| [0012](0012-global-capture-pipeline.md) | The Global Capture Pipeline | Accepted |
| [0013](0013-structural-editing-reads-our-own-parser.md) | Structural Editing Reads Our Own Parser | Accepted |
| [0014](0014-repeating-tasks-move-in-place.md) | A Repeating Task Moves In Place, and Is Never Marked Done | Accepted |
| [0015](0015-section-references-are-fragments.md) | A Section Reference Is a Fragment, and the Graph Stays Document-Level | Accepted |
| [0016](0016-renaming-a-tag-is-one-action.md) | Renaming a Tag Rewrites Every File, as One Action | Accepted |
| [0017](0017-merging-a-tag-is-a-rename.md) | Merging a Tag Is a Rename With a Target | Accepted |
| [0018](0018-named-blocks-are-addressable.md) | A Named Block Is Addressed Inside Its Document | Accepted |
| [0019](0019-templates-are-workspace-files.md) | Templates Are Workspace Files, Expanded When They Are Used | Accepted |
| [0020](0020-modification-time-comes-from-the-carrier.md) | A File's Time Comes From the Carrier, and May Be Missing | Accepted |
| [0021](0021-consolidating-entries-adds-a-note.md) | Consolidating Entries Adds a Note, and Keeps the Originals | Accepted |
| [0022](0022-history-lives-beside-the-workspace.md) | History Lives Beside the Workspace, and Is Taken at the Port | Accepted |
| [0023](0023-the-bridge-answers-only-this-machine.md) | The Local Bridge Answers Only This Machine's Own Windows | Accepted |
| [0024](0024-a-task-state-is-a-declared-keyword.md) | A Task's State Is a Keyword the Document Declared | Accepted |
| [0025](0025-the-inbox-is-a-timeline.md) | The Inbox Is a Timeline, and a Diary Is a Way of Reading It | Accepted |
| [0026](0026-the-chat-has-two-homes.md) | The Chat Has Two Homes | Accepted |
| [0027](0027-an-output-remembers-where-it-came-from.md) | An Output Remembers Where It Came From | Accepted |
| [0028](0028-calendar-and-time-records.md) | The Calendar and the Time Records Sit on Timestamps the Files Already Have | Accepted |
| [0029](0029-the-agenda-reads-two-promises.md) | The Agenda Reads Two Promises, and Keeps What the Document Parked | Accepted |
| [0030](0030-an-entry-keeps-its-dates.md) | An Entry Keeps Its Dates, and the Tasks Inside It Inherit Them | Accepted |
| [0031](0031-one-fixture-set-two-layers.md) | One Fixture Set, in Two Layers, Shared by Both Shapes of OrgDown | Accepted |
| [0032](0032-promotion-is-one-act.md) | Promotion Is One Act, With Three Destinations | Accepted |
| [0033](0033-the-calendar-is-shaped-like-apples.md) | The Calendar Is Shaped Like Apple's | Accepted |
| [0034](0034-the-timeline-reads-like-a-conversation.md) | The Timeline Reads Like a Conversation, With a Ruler Beside It | Accepted |
| [0035](0035-the-review-collects-what-nothing-came-of.md) | The Review Collects What Nothing Has Come Of | Accepted |
| [0036](0036-an-agent-proposes-the-program-writes.md) | An Agent Proposes, the Program Writes | Accepted |
| [0037](0037-ics-is-the-calendar-boundary.md) | ICS Is the Calendar Boundary, in Both Directions | Accepted |
| [0038](0038-an-agent-may-point-at-material.md) | An Agent May Point at Material, the Program Fetches It | Accepted |
| [0039](0039-the-shell-owns-the-folder.md) | The Shell Owns the Folder, and Both Halves Read It | Accepted |
| [0040](0040-a-conversation-is-a-file.md) | A Conversation Is a File, and a Question Joins It | Accepted |
| [0041](0041-finishing-a-task-writes-the-moment.md) | Finishing a Task Writes the Moment | Accepted |
| [0042](0042-the-agenda-says-what-is-due-now.md) | The Agenda Says What Is Due Now | Accepted, suspended by ADR-0305 |
| [0043](0043-emphasis-is-markup.md) | Emphasis Is Markup | Accepted |
| [0044](0044-live-preview-is-how-editing-looks.md) | Live Preview Is How Editing Looks | Accepted |
| [0045](0045-a-widget-is-a-view-of-the-file.md) | A Widget Is a View of the File | Accepted |
| [0046](0046-the-document-is-grouped-in-core.md) | The Document Is Grouped in Core | Accepted |
| [0047](0047-a-table-is-drawn-until-you-are-in-it.md) | A Table Is Drawn Until You Are In It | Accepted |
| [0048](0048-a-block-folds-into-its-name.md) | A Block Folds Into Its Name | Accepted, revised by ADR-0331, ADR-0335 and ADR-0337 |
| [0049](0049-a-documents-path-is-where-its-file-is.md) | A Document's Path Is Where Its File Is | Accepted |
| [0050](0050-one-switch-for-what-the-network-may-read.md) | One Switch for What the Network May Read | Accepted |
| [0051](0051-the-review-asks-for-a-time.md) | The Review Asks for a Time | Accepted, suspended by ADR-0305 |
| [0052](0052-code-is-drawn-as-the-language-it-names.md) | Code Is Drawn As The Language It Names | Accepted |
| [0053](0053-a-list-item-is-an-item-while-you-write.md) | A List Item Is an Item While You Write | Accepted |
| [0054](0054-the-fold-marker-is-a-chevron-not-a-strip.md) | The Fold Marker Is a Chevron, Not a Strip | Accepted, revised in part by ADR-0337 |
| [0055](0055-the-writing-is-the-same-text-as-the-reading.md) | The Writing Is the Same Text as the Reading | Accepted |
| [0056](0056-a-link-can-be-looked-at-before-it-is-followed.md) | A Link Can Be Looked at Before It Is Followed | Accepted |
| [0057](0057-the-reading-surface-draws-the-document.md) | The Reading Surface Draws the Document, Not the Syntax | Accepted, revised by ADR-0338 |
| [0058](0058-a-value-is-drawn-as-a-value.md) | A Value Is Drawn as a Value, in the Application's Own Words | Accepted |
| [0059](0059-a-document-has-a-size-and-a-measure.md) | A Document Has a Size and a Measure | Accepted |
| [0060](0060-the-outline-is-beside-the-writing.md) | The Outline Is Beside the Writing | Accepted, revised by ADR-0306 |
| [0061](0061-a-backlink-says-where-it-comes-from.md) | A Backlink Says Where It Comes From | Accepted |
| [0062](0062-the-whole-document-folds-from-the-palette.md) | The Whole Document Folds, From the Palette | Accepted, revised by ADR-0337 |
| [0063](0063-the-export-reads-the-same-grouping.md) | The Export Reads the Same Grouping | Accepted |
| [0064](0064-one-engine-for-code-everywhere.md) | One Engine for Code, Wherever It Is Drawn | Accepted |
| [0065](0065-enabling-a-plugin-is-the-users-answer.md) | Enabling a Plugin Is the User's Answer | Accepted |
| [0066](0066-a-published-page-may-be-found-only-if-asked.md) | A Published Page May Be Found Only If Asked | Accepted |
| [0067](0067-by-meaning-when-no-word-matched.md) | By Meaning, When No Word Matched | Superseded by ADR-0347 |
| [0068](0068-a-discovery-is-what-the-graph-cannot-say.md) | A Discovery Is What the Graph Cannot Say | Superseded by ADR-0347 |
| [0069](0069-an-outline-is-a-tree-in-a-pane.md) | An Outline Is a Tree in a Pane | Accepted |
| [0070](0070-a-revisit-is-a-rule-and-a-judgement.md) | A Revisit Is a Rule and a Judgement | Accepted |
| [0071](0071-a-theme-is-counted-then-named.md) | A Theme Is Counted, Then Named | Accepted |
| [0072](0072-old-knowledge-is-found-by-the-users-own-edges.md) | Old Knowledge Is Found by the User’s Own Edges | Accepted |
| [0073](0073-a-gap-is-a-shape-your-other-notes-have.md) | A Gap Is a Shape Your Other Notes Have | Accepted |
| [0074](0074-the-positive-verdict-is-in-the-files.md) | The Positive Verdict Is in the Files; the Negative One Needs a Store | Accepted |
| [0075](0075-an-import-says-what-it-could-not-read.md) | An Import Says What It Could Not Read | Accepted |
| [0076](0076-a-shipped-app-runs-what-it-ships.md) | A Shipped App Runs What It Ships | Accepted |
| [0077](0077-a-folder-arrives-with-its-pictures.md) | A Folder Arrives With Its Pictures | Accepted |
| [0078](0078-the-outline-folds-to-a-rail.md) | The Outline Folds to a Rail | Accepted, revised by ADR-0306 |
| [0079](0079-a-page-and-an-outline-are-read-conservatively.md) | A Page and an Outline Are Read Conservatively | Accepted |
| [0080](0080-a-note-takes-attachments-the-way-the-capture-box-does.md) | A Note Takes Attachments the Way the Capture Box Does | Accepted |
| [0081](0081-a-slash-command-writes-an-element-or-asks-for-one.md) | A Slash Command Writes an Element, or Asks for One | Accepted |
| [0082](0082-the-vocabulary-is-a-tree.md) | The Vocabulary Is a Tree | Accepted |
| [0083](0083-a-note-is-reached-by-its-name.md) | A Note Is Reached by Its Name | Accepted |
| [0084](0084-a-milestone-is-a-snapshot-with-a-name.md) | A Milestone Is a Snapshot With a Name | Accepted |
| [0085](0085-a-word-file-is-a-zip-of-parts.md) | A Word File Is a Zip of Parts | Accepted |
| [0086](0086-a-book-is-the-same-document-packaged.md) | A Book Is the Same Document, Packaged | Accepted |
| [0087](0087-a-hierarchy-is-proposed-not-applied.md) | A Hierarchy Is Proposed, Not Applied | Accepted |
| [0088](0088-a-paper-is-read-where-it-is-quoted.md) | A Paper Is Read Where It Is Quoted | Accepted |
| [0089](0089-a-tab-is-a-note.md) | A Tab Is a Note | Accepted |
| [0090](0090-a-file-dropped-on-a-note-lands-in-the-note.md) | A File Dropped on a Note Lands in the Note | Accepted |
| [0091](0091-a-word-file-is-read-by-unpacking-it.md) | A Word File Is Read by Unpacking It | Accepted |
| [0092](0092-a-folded-outline-is-a-ruler.md) | A Folded Outline Is a Ruler of the Document | Accepted, revised by ADR-0108 and ADR-0306 |
| [0093](0093-a-capture-box-records-and-the-shell-grants-what-a-feature-uses.md) | A Capture Box Records, and the Shell Grants Only What a Feature Uses | Accepted |
| [0094](0094-a-block-is-moved-by-its-handle.md) | A Block Is Moved by Its Handle | Accepted |
| [0095](0095-a-video-plays-only-when-it-is-asked-to.md) | A Video Plays Only When It Is Asked To | Accepted |
| [0096](0096-a-note-leaves-as-a-file-of-its-own.md) | A Note Leaves as a File of Its Own | Accepted |
| [0097](0097-a-time-report-is-read-out-of-the-clock-lines.md) | A Time Report Is Read Out of the Clock Lines | Accepted |
| [0098](0098-a-clock-can-be-corrected-by-hand.md) | A Clock Can Be Corrected by Hand | Accepted |
| [0099](0099-a-block-travels-to-another-note.md) | A Block Travels to Another Note | Accepted |
| [0100](0100-two-versions-can-be-compared.md) | Two Versions Can Be Compared | Accepted |
| [0101](0101-a-library-is-a-book.md) | A Library Is a Book | Accepted |
| [0102](0102-a-sentence-becomes-a-query.md) | A Sentence Becomes a Query | Superseded by ADR-0347 |
| [0103](0103-a-suggestion-becomes-a-task.md) | A Suggestion Becomes a Task | Accepted |
| [0104](0104-a-second-column-to-look-at.md) | A Second Column to Look At | Accepted |
| [0105](0105-a-notebook-is-many-notes.md) | A Notebook Is Many Notes | Accepted |
| [0106](0106-a-reader-may-bring-its-own-files.md) | A Reader May Bring Its Own Files | Accepted |
| [0107](0107-a-notion-export-is-a-zip-of-pages.md) | A Notion Export Is a Zip of Pages | Accepted |
| [0108](0108-a-folded-outline-is-a-map-of-the-note.md) | A Folded Outline Is a Map of the Note | Accepted, revised by ADR-0306 |
| [0109](0109-a-pin-is-a-promise-the-workspace-keeps.md) | A Pin Is a Promise the Workspace Keeps | Accepted |
| [0110](0110-a-tab-goes-where-it-was-dropped.md) | A Tab Goes Where It Was Dropped | Accepted |
| [0111](0111-a-block-can-be-carried-to-another-note.md) | A Block Can Be Carried to Another Note by Hand | Accepted |
| [0112](0112-a-held-option-makes-the-drop-a-copy.md) | A Held Option Makes the Drop a Copy | Accepted |
| [0113](0113-a-drag-scrolls-the-box-it-is-over.md) | A Drag Scrolls the Box It Is Over | Accepted |
| [0114](0114-a-selection-is-several-blocks.md) | A Selection Is Several Blocks | Accepted |
| [0115](0115-a-closed-tab-is-offered-back.md) | A Closed Tab Is Offered Back | Accepted |
| [0116](0116-the-insertion-menu-is-sections-and-never-vanishes.md) | The Insertion Menu Is Sections, and Never Vanishes Silently | Accepted |
| [0117](0117-a-view-remembers-how-its-answers-are-read.md) | A View Remembers How Its Answers Are Read | Accepted |
| [0118](0118-a-document-that-leaves-carries-its-own-addresses.md) | A Document That Leaves Carries Its Own Addresses | Accepted |
| [0119](0119-a-rule-is-a-query-with-an-act.md) | A Rule Is a Query With an Act | Accepted |
| [0120](0120-a-ring-takes-the-shape-of-the-field.md) | A Ring Takes the Shape of the Field | Accepted |
| [0121](0121-the-margin-belongs-to-the-document.md) | The Margin Belongs to the Document | Accepted |
| [0122](0122-an-entry-is-a-card-and-the-moment-is-on-it.md) | An Entry Is a Card, and the Moment Is on It | Accepted |
| [0123](0123-the-shell-has-two-shapes.md) | The Shell Has Two Shapes | Accepted |
| [0124](0124-a-task-opens-where-it-is-read.md) | A Task Opens in a Panel Beside the List | Accepted |
| [0125](0125-the-plugin-boundary-is-drawn-by-ownership.md) | The Plugin Boundary Is Drawn by Ownership | Accepted |
| [0126](0126-a-cluster-is-a-name-the-workspace-already-uses.md) | A Cluster Is a Name the Workspace Already Uses | Accepted |
| [0127](0127-a-cluster-is-a-workbench-for-one-output.md) | A Cluster Is a Workbench for One Output | Accepted |
| [0128](0128-an-edge-between-materials-is-a-link-in-the-text.md) | An Edge Between Materials Is a Link in the Text | Accepted |
| [0129](0129-gathering-writes-the-reference.md) | Gathering Writes the Reference | Accepted |
| [0130](0130-a-workbench-composes-through-the-same-review.md) | A Workbench Composes Through the Same Review | Accepted |
| [0131](0131-a-material-is-used-where-the-sentence-is.md) | A Material Is Used Where the Sentence Is | Accepted |
| [0132](0132-the-workbench-holds-the-references.md) | The Workbench Holds the References | Accepted |
| [0133](0133-a-node-expands-into-its-own-references.md) | A Node Expands Into Its Own References | Accepted |
| [0134](0134-a-plugin-can-ask-to-be-woken.md) | A Plugin Can Ask to Be Woken | Accepted |
| [0135](0135-a-plugins-configuration-is-a-file-beside-it.md) | A Plugin's Configuration Is a File Beside It | Accepted |
| [0136](0136-a-scheduled-plugin-runs-while-the-application-is-open.md) | A Scheduled Plugin Runs While the Application Is Open | Accepted |
| [0137](0137-a-canvas-is-zoomed-and-fitted.md) | A Canvas Is Zoomed, and Fitted | Accepted |
| [0138](0138-following-a-link-is-not-taking-one.md) | Following a Link Is Not Taking One | Accepted |
| [0139](0139-filing-is-where-the-line-is.md) | Filing Is Where the Line Is | Accepted |
| [0140](0140-a-plugin-can-produce-a-file.md) | A Plugin Can Produce a File | Accepted |
| [0141](0141-a-workbench-can-name-who-produces-its-output.md) | A Workbench Can Name Who Produces Its Output | Accepted |
| [0142](0142-a-header-at-320px-keeps-room-for-its-title.md) | A Header at 320px Keeps Room for Its Title | Accepted |
| [0143](0143-a-plugin-says-which-versions-it-was-written-for.md) | A Plugin Says Which Versions It Was Written For | Accepted |
| [0144](0144-a-preview-is-one-rule.md) | A Preview Is One Rule, and It Is the Writing | Accepted |
| [0145](0145-a-refused-file-is-said-out-loud.md) | A Refused File Is Said Out Loud | Accepted |
| [0146](0146-the-agenda-answers-what-am-i-waiting-on.md) | The Agenda Answers "What Am I Waiting On" | Accepted |
| [0147](0147-a-clock-you-forgot-to-start.md) | A Clock You Forgot to Start Can Be Written Afterwards | Accepted |
| [0148](0148-a-subscribed-event-can-be-kept.md) | A Subscribed Event Can Be Kept, and It Keeps Its Identity | Accepted |
| [0149](0149-a-folder-opened-with-the-application.md) | A Folder Opened With the Application Is the Workspace | Accepted |
| [0150](0150-a-plugin-may-refresh-what-it-produced.md) | A Plugin May Refresh What It Produced | Accepted |
| [0151](0151-a-link-can-name-a-note.md) | A Link Can Name a Note | Accepted |
| [0152](0152-the-day-can-record-itself.md) | The Day Can Record Itself, and Only What You Confirm Is Written | Accepted |
| [0153](0153-a-name-finds-the-note-it-names.md) | A Name Finds the Note That Answers to It, and a Missing One Can Be Written | Accepted |
| [0154](0154-a-journal-is-also-a-book.md) | A Journal Is Also a Book, and It Is Read Forward | Accepted |
| [0155](0155-a-document-can-ask-for-its-own-contents.md) | A Document Can Ask for Its Own Contents | Accepted |
| [0156](0156-an-export-can-be-looked-at-first.md) | An Export Can Be Looked At Before It Is Written | Accepted |
| [0157](0157-a-rule-can-tidy-what-is-already-written.md) | A Rule Can Tidy What Is Already Written, After Showing Its Plan | Accepted |
| [0158](0158-a-suggestion-outlives-the-page.md) | A Suggestion Outlives the Page, and the Application Asks by Itself | Accepted |
| [0159](0159-a-plugin-is-reachable-where-the-writing-happens.md) | A Plugin Is Reachable Where the Writing Happens | Accepted |
| [0160](0160-a-plugin-can-contribute-an-export-theme.md) | A Plugin Can Contribute an Export Theme, as Data | Accepted |
| [0161](0161-an-entry-remembers-which-plugin-proposed-it.md) | An Entry Remembers Which Plugin Proposed It | Accepted |
| [0162](0162-the-demo-strip-scrolls-with-the-page.md) | The Demo Strip Scrolls With the Page | Accepted |
| [0163](0163-a-format-the-application-does-not-read.md) | A Format the Application Does Not Read Can Be a Plugin's Job | Accepted |
| [0164](0164-a-transcription-engine-is-a-workspace-setting.md) | A Transcription Engine Is a Workspace Setting | Accepted |
| [0165](0165-a-reminder-remembers-what-it-said.md) | A Reminder Remembers What It Said | Accepted, suspended by ADR-0305 |
| [0166](0166-a-judgement-outlives-the-page.md) | A Judgement Outlives the Page | Accepted |
| [0167](0167-a-connector-is-a-scheduled-plugin.md) | A Connector Is a Scheduled Plugin With One Owned File | Accepted |
| [0168](0168-a-note-can-embed-another-notes-block.md) | A Note Can Embed Another Note's Block | Accepted |
| [0169](0169-an-include-reaches-every-output.md) | An Include Reaches Every Output | Accepted |
| [0170](0170-a-discovery-outlives-the-page.md) | A Discovery Outlives the Page | Accepted |
| [0171](0171-a-search-compares-folded-text.md) | A Search Compares Folded Text | Accepted |
| [0172](0172-the-second-column-lives-in-the-address.md) | The Second Column Lives in the Address | Accepted |
| [0173](0173-a-reading-surface-resolves-an-include.md) | A Reading Surface Resolves an Include | Accepted |
| [0174](0174-an-answer-beside-the-workspace.md) | An Answer Beside the Workspace | Accepted |
| [0175](0175-a-register-is-checked-for-repeated-text.md) | A Register Is Checked for Repeated Text | Accepted |
| [0176](0176-an-agent-sees-the-notes-first.md) | An Agent Sees the Notes First | Accepted |
| [0177](0177-a-follow-up-searches-for-itself.md) | A Follow-up Searches for Itself | Accepted |
| [0178](0178-a-header-may-not-take-the-window.md) | A Header May Not Take the Window | Accepted |
| [0179](0179-a-lookup-folds-what-was-typed.md) | A Lookup Folds What Was Typed | Accepted |
| [0180](0180-taking-the-workspace-with-you.md) | Taking the Workspace With You | Accepted |
| [0181](0181-the-first-visit-is-a-state.md) | The First Visit Is a State | Accepted |
| [0182](0182-an-hour-can-be-filed-elsewhere.md) | An Hour Can Be Filed Elsewhere | Accepted |
| [0183](0183-one-sitting-can-be-two.md) | One Sitting Can Be Two | Accepted |
| [0184](0184-where-the-time-went-by-tag.md) | Where the Time Went, by Tag | Accepted |
| [0185](0185-a-plugin-can-transcribe.md) | A Plugin Can Transcribe | Accepted |
| [0186](0186-a-file-named-for-a-day-is-a-bucket.md) | A File Named for a Day Is a Bucket | Accepted |
| [0187](0187-the-gate-builds-the-application.md) | The Gate Builds the Application It Ships | Accepted |
| [0188](0188-a-view-names-the-files-it-cannot-read.md) | A View Names the Files It Cannot Read | Accepted |
| [0189](0189-a-subtree-has-its-own-total.md) | A Subtree Has Its Own Total | Accepted |
| [0190](0190-an-include-reads-the-parameters-org-reads.md) | An Include Reads the Parameters Org Reads | Accepted |
| [0191](0191-both-books-carry-what-they-were-made-of.md) | Both Books Carry What They Were Made Of | Accepted |
| [0192](0192-a-plugin-has-a-typed-entry-point.md) | The Contract Is a Package, and a Plugin Can Be Tried Before It Is Installed | Accepted |
| [0193](0193-a-folder-that-cannot-be-read-is-named.md) | A Folder That Cannot Be Read Is Named | Accepted |
| [0194](0194-a-day-is-the-day-you-are-living-in.md) | A Day Is the Day You Are Living In | Accepted |
| [0195](0195-a-template-can-ask.md) | A Template Can Ask | Accepted |
| [0196](0196-a-note-answers-to-more-than-its-title.md) | A Note Answers to More Than Its Title | Accepted |
| [0197](0197-a-name-is-findable-where-a-note-is-offered.md) | A Name Is Findable Wherever a Note Is Offered | Accepted |
| [0198](0198-a-list-names-the-numbered-elements.md) | A List Names the Elements Org Numbers | Accepted |
| [0199](0199-a-book-opens-on-the-picture-the-document-names.md) | A Book Opens on the Picture the Document Names | Accepted |
| [0200](0200-a-name-is-a-place-in-word-too.md) | A Name Is a Place in Word Too | Accepted |
| [0201](0201-how-many-of-each-you-want.md) | How Many of Each You Want | Accepted |
| [0202](0202-a-smaller-number-is-a-smaller-request.md) | A Smaller Number Is a Smaller Request | Accepted |
| [0203](0203-a-reference-is-a-link-in-word-too.md) | A Reference Is a Link in Word Too | Accepted |
| [0204](0204-a-template-can-be-renamed-where-it-is-listed.md) | A Template Can Be Renamed Where It Is Listed | Accepted |
| [0205](0205-a-templates-text-is-editable-where-it-is-listed.md) | A Template's Text Is Editable Where It Is Listed | Accepted |
| [0206](0206-a-passage-keeps-the-indentation-of-its-directive.md) | A Passage Keeps the Indentation of Its Directive | Accepted |
| [0207](0207-a-directive-inside-a-block-is-that-blocks-text.md) | A Directive Inside a Block Is That Block's Text | Accepted |
| [0208](0208-a-byte-file-is-not-a-passage.md) | A Byte File Is Not a Passage | Accepted |
| [0209](0209-the-time-report-leaves-as-a-spreadsheet.md) | The Time Report Leaves as a Spreadsheet | Accepted |
| [0210](0210-the-tag-report-leaves-as-a-table-without-a-total.md) | The Tag Report Leaves as a Table Without a Total | Accepted |
| [0211](0211-a-url-typed-as-itself-is-a-link.md) | A URL Typed as Itself Is a Link | Accepted |
| [0212](0212-a-code-block-can-be-copied.md) | A Code Block Can Be Copied | Accepted |
| [0213](0213-a-note-can-ask-to-be-seen.md) | A Note Can Ask to Be Seen | Superseded by ADR-0288 |
| [0214](0214-what-the-clipboard-holds.md) | What the Clipboard Holds | Accepted |
| [0215](0215-a-mailto-typed-as-itself-is-a-link-too.md) | A `mailto:` Typed as Itself Is a Link Too | Accepted |
| [0216](0216-a-video-is-a-card-or-a-player.md) | A Video Is a Card or a Player | Accepted |
| [0217](0217-a-link-card-is-asked-for.md) | A Link Card Is Asked For | Accepted |
| [0218](0218-a-record-is-a-file.md) | A Record Is a File, and Every Mention of One Is a File | Accepted |
| [0219](0219-hostile-text-and-a-big-workspace.md) | Hostile Text and a Big Workspace Are Ordinary Input | Accepted |
| [0220](0220-the-editor-keeps-the-keys-a-text-field-has.md) | The Editor Keeps the Keys a Text Field Has | Accepted |
| [0221](0221-every-chord-is-pressed.md) | Every Chord the Application Advertises Is Pressed | Accepted |
| [0222](0222-the-box-owns-undo-while-it-has-text.md) | The Box Owns Undo While It Has Text in It | Accepted |
| [0223](0223-a-menu-is-measured-where-the-focus-is.md) | A Menu Is Measured Where the Focus Is | Accepted |
| [0224](0224-a-control-that-waits-for-a-pointer.md) | A Control That Waits for a Pointer Has to Exist Without One | Accepted |
| [0225](0225-a-hit-target-is-what-the-finger-hits.md) | A Hit Target Is What the Finger Hits | Accepted |
| [0226](0226-the-accessibility-promises-are-asked-of-the-screen.md) | The Accessibility Promises Are Asked of the Screen | Accepted |
| [0227](0227-what-a-picture-and-a-recording-are-to-a-reader.md) | What a Picture and a Recording Are to a Reader | Accepted |
| [0228](0228-someone-who-asked-for-less-motion-means-it.md) | Someone Who Asked for Less Motion Means It | Accepted |
| [0229](0229-the-iso-spelling-is-a-file-name-not-a-label.md) | The ISO Spelling Is a File Name, Not a Label | Accepted |
| [0230](0230-a-count-does-not-jitter.md) | A Count Does Not Jitter | Accepted |
| [0231](0231-an-empty-state-is-read.md) | An Empty State Is Read | Accepted |
| [0232](0232-the-icon-rules-measured.md) | The Icon Rules, Measured | Accepted |
| [0233](0233-the-type-scale-declared-and-drawn.md) | The Type Scale, Declared and Drawn | Accepted |
| [0234](0234-shape-and-elevation-as-the-tokens-draw-them.md) | Shape and Elevation, as the Tokens Draw Them | Accepted |
| [0235](0235-the-probes-and-their-register-agree.md) | The Probes and Their Register Agree | Accepted |
| [0236](0236-nothing-leaves-unless-it-was-asked.md) | Nothing Leaves the Machine Unless Somebody Asked | Accepted |
| [0237](0237-the-address-decides-not-the-header.md) | The Address Decides, Not the Header | Accepted |
| [0238](0238-a-published-address-cannot-walk-out.md) | A Published Address Cannot Walk Out of the Workspace | Accepted |
| [0239](0239-the-network-reaches-one-feed-and-nothing-else.md) | The Network Reaches One Feed and Nothing Else | Accepted |
| [0240](0240-a-page-may-not-make-a-window.md) | A Page May Not Make a Window | Accepted |
| [0241](0241-the-menu-bar-is-the-products.md) | The Menu Bar Is the Product's, Not Electron's | Accepted |
| [0242](0242-the-application-wears-the-products-mark.md) | The Application Wears the Product's Mark | Accepted |
| [0243](0243-the-installer-is-a-command.md) | The Installer Is a Command, and It Needs a Session | Accepted |
| [0244](0244-the-machines-record-has-its-own-word.md) | The Machine's Record Has Its Own Word | Accepted |
| [0245](0245-a-stage-table-cannot-call-a-finished-thing-pending.md) | A Stage Table Cannot Call a Finished Thing Pending | Accepted |
| [0246](0246-what-a-plugin-produced-is-visible.md) | What a Plugin Produced Is Visible Where You Run It | Accepted |
| [0247](0247-a-completion-list-is-an-offer.md) | A Completion List Is an Offer | Accepted |
| [0248](0248-the-request-can-be-written-down.md) | The Request Can Be Written Down | Accepted |
| [0249](0249-a-clip-comes-through-a-token.md) | A Clip Comes Through a Token, and Only a Token | Accepted |
| [0250](0250-the-bookmarklet-is-made-here.md) | The Bookmarklet Is Made Here | Accepted |
| [0251](0251-a-picture-can-sit-on-a-workbench.md) | A Picture Can Sit on a Workbench | Accepted |
| [0252](0252-the-installation-remembers-more-than-one-folder.md) | The Installation Remembers More Than One Folder | Accepted |
| [0253](0253-a-test-may-not-depend-on-which-day-it-is-run.md) | A Test May Not Depend on Which Day It Is Run | Accepted |
| [0254](0254-a-remembered-answer-in-a-test-is-dated-from-today.md) | A Remembered Answer in a Test Is Dated From Today | Accepted |
| [0255](0255-the-module-map-does-not-carry-status.md) | The Module Map Does Not Carry Status | Accepted |
| [0256](0256-one-workspace-file-name-has-one-home.md) | One Workspace File Name Has One Home | Accepted |
| [0257](0257-values-are-drawn-as-shapes-when-asked.md) | Values Are Drawn as Shapes When the Workspace Asks | Accepted |
| [0258](0258-a-floating-notice-is-not-a-wall.md) | A Floating Notice Is Not a Wall | Accepted |
| [0259](0259-the-capture-paths-are-walked-one-question-at-a-time.md) | The Capture Paths Are Walked, One Question at a Time | Accepted |
| [0260](0260-interface-themes-are-orthogonal-to-appearance.md) | Interface Themes Are Orthogonal to Appearance | Accepted |
| [0261](0261-a-workbench-reads-one-document-in-two-views.md) | A Workbench Reads One Document in Two Views | Accepted |
| [0262](0262-the-note-holds-its-references-and-canvas.md) | A Note Holds Its References and Canvas | Accepted |
| [0263](0263-today-is-the-home-the-record-stays-timeline.md) | Today Is the Home, the Record Stays Timeline | Superseded by ADR-0264 |
| [0264](0264-the-record-is-the-home-and-review-is-one-surface.md) | The Record Is the Home, and Review Is One Surface | Accepted |
| [0265](0265-one-fold-mark-across-browser-dock-and-menu-bar.md) | One Fold Mark Across Browser, Dock, and Menu Bar | Accepted |
| [0266](0266-mist-replaces-da-vinci.md) | Mist Replaces Da Vinci | Accepted, revised by ADR-0317 |
| [0267](0267-demo-dates-follow-today.md) | Demo Dates Follow Today, and the Dataset Reports from the Rail | Accepted |
| [0268](0268-the-window-has-a-chrome-and-a-solid-plane.md) | The Window Has a Chrome, and Its Plane Is One Solid Colour | Accepted, revised by ADR-0317 |
| [0269](0269-the-journal-reads-in-both-directions.md) | The Journal Reads in Both Directions | Accepted |
| [0270](0270-the-window-strip-holds-the-open-documents.md) | The Window's Strip Holds the Open Documents | Superseded by ADR-0314 |
| [0271](0271-the-journal-says-less-and-sits-closer.md) | The Journal Says Less, and Sits Closer | Accepted |
| [0272](0272-the-journal-reads-forward-only.md) | The Journal Reads Forward Only | Accepted |
| [0273](0273-the-rail-stands-level-and-the-prompt-wears-no-frame.md) | The Rail Stands Level, and the Prompt Wears No Frame | Accepted |
| [0274](0274-the-rail-reports-the-writing-as-a-calendar.md) | The Rail Reports the Writing as a Calendar | Superseded by ADR-0275 |
| [0275](0275-the-rails-report-is-three-figures.md) | The Rail’s Report Is Three Figures | Accepted |
| [0276](0276-the-composer-stands-on-paper-above-the-stream.md) | The Composer Stands on Paper, Above the Stream | Accepted |
| [0277](0277-the-ledger-says-what-a-document-is.md) | The Ledger Says What a Document Is | Accepted |
| [0278](0278-tasks-read-as-tabs-and-the-work-in-hand.md) | Tasks Read as Tabs and the Work in Hand | Accepted |
| [0279](0279-settings-are-a-panel-with-a-margin.md) | Settings Are a Panel With a Margin | Accepted |
| [0280](0280-the-first-visit-is-a-page-and-the-start-is-a-choice.md) | The First Visit Is a Page, and the Start Is a Choice | Accepted |
| [0281](0281-the-review-is-one-page-with-three-readings.md) | The Review Is One Page With Three Readings | Superseded by ADR-0288 |
| [0282](0282-the-phone-bar-carries-three-places-and-one-capture.md) | The Phone Bar Carries Three Places and One Capture | Accepted |
| [0283](0283-the-journal-names-itself-and-keeps-its-references-beside-it.md) | The Journal Names Itself, and Keeps What It Refers To Beside It | Accepted |
| [0284](0284-each-reading-opens-with-one-thing.md) | Each Reading Opens With One Thing | Superseded by ADR-0288 |
| [0285](0285-a-document-is-one-surface.md) | A Document Is One Surface, and Its Materials Stand Beside It | Accepted, superseded in part by ADR-0289 and ADR-0290 |
| [0286](0286-an-overlay-opens-the-same-way.md) | Every Overlay Opens the Same Way, and Says What It Is | Accepted |
| [0287](0287-the-input-method-owns-the-keys-it-is-using.md) | The Input Method Owns the Keys It Is Using | Accepted |
| [0288](0288-one-page-for-the-week.md) | One Page for the Week, Called 光阴 | Accepted |
| [0289](0289-one-face-for-a-document.md) | A Document Has One Face, Whether It Is Read or Written | Accepted, amended by ADR-0291 |
| [0290](0290-a-reference-stands-beside-its-line.md) | A Reference Stands Beside the Line That Quotes It | Accepted, revised by ADR-0304 |
| [0291](0291-an-entry-is-always-the-editor.md) | An Entry Is Always the Editor | Accepted |
| [0292](0292-a-tab-is-a-document-history-is-the-windows.md) | A Tab Is a Document, History Is the Window's | Accepted |
| [0293](0293-a-folder-of-org-files-is-a-workspace-already.md) | A Folder of Org Files Is a Workspace Already | Accepted |
| [0294](0294-a-change-is-news-only-when-somebody-else-made-it.md) | A Change Is News Only When Somebody Else Made It | Accepted |
| [0295](0295-line-preview-reveals-the-caret-line.md) | Line Preview Reveals the Caret's Line | Accepted |
| [0296](0296-controls-explain-themselves.md) | Controls Explain Themselves; Copy Reports State | Accepted |
| [0297](0297-every-page-shares-one-reading-rail.md) | Every Page Shares One Reading Rail | Superseded by ADR-0298 |
| [0298](0298-a-destination-does-not-repeat-its-name.md) | A Destination Does Not Repeat Its Name | Accepted, revised by ADR-0300, ADR-0301, ADR-0303 and ADR-0316 |
| [0299](0299-a-tab-strip-appears-only-when-it-has-work.md) | A Tab Strip Appears Only When It Has Work to Do | Superseded by ADR-0314 |
| [0300](0300-a-document-begins-on-the-page-rail.md) | A Document Begins on the Page Rail | Accepted, revised by ADR-0301, ADR-0303 and ADR-0316 |
| [0301](0301-a-document-has-no-command-bar.md) | A Document Has No Command Bar | Accepted |
| [0302](0302-a-portal-widget-owns-its-full-height.md) | A Portal Widget Owns Its Full Height | Accepted |
| [0303](0303-a-page-title-is-content-on-the-page-rail.md) | A Page Title Is Content on the Page Rail | Accepted, revised by ADR-0316 |
| [0304](0304-a-directory-stands-left-of-the-document.md) | A Directory Stands Left of the Document | Accepted, revised by ADR-0306 and ADR-0315 |
| [0305](0305-notifications-are-off.md) | Notifications Are Off While the Surface Settles | Accepted |
| [0306](0306-an-outline-does-not-set-the-page.md) | An Outline Does Not Set the Page | Accepted, revised by ADR-0315 |
| [0307](0307-a-material-group-is-an-annotation.md) | A Material Group Is an Annotation, Not a Panel | Accepted |
| [0308](0308-material-marginalia-are-a-reading-surface.md) | Material Marginalia Are a Reading Surface, Not a Card Stack | Accepted |
| [0309](0309-the-shell-uses-a-compact-document-identity.md) | The Shell Uses a Compact Document Identity | Superseded by ADR-0313 |
| [0310](0310-open-documents-live-in-the-window-strip.md) | Open Documents Live in the Window Strip | Superseded by ADR-0313, ADR-0314 and ADR-0319 |
| [0311](0311-a-second-column-never-takes-the-reading-measure.md) | A Second Column Never Takes the Reading Measure | Superseded by ADR-0312 |
| [0312](0312-the-window-owns-the-inspector.md) | The Window Owns the Inspector | Superseded by ADR-0313 |
| [0313](0313-the-rail-changes-its-subject-not-its-frame.md) | The Rail Changes Its Subject, Not Its Frame | Accepted, revised by ADR-0314, ADR-0315, ADR-0317 and ADR-0340 |
| [0314](0314-workspace-tabs-name-destinations-and-hold-open-notes.md) | Workspace Tabs Name Destinations and Hold Open Notes | Superseded by ADR-0319 |
| [0315](0315-a-document-has-one-switchable-outline-and-reference-margin.md) | A Document Has One Switchable Outline and Reference Margin | Superseded by ADR-0325 |
| [0316](0316-the-work-strip-names-the-destination.md) | The Work Strip Names the Destination | Accepted, revised by ADR-0319 |
| [0317](0317-the-window-uses-a-lifted-stage-and-a-shared-chat-plane.md) | The Window Uses a Lifted Stage and a Shared Chat Plane | Accepted, revised by ADR-0319 |
| [0318](0318-a-chat-shell-does-not-own-the-runtime.md) | A Chat Shell Does Not Own OrgDown's Runtime | Accepted |
| [0319](0319-the-window-chrome-holds-controls-home-and-open-documents.md) | The Window Chrome Holds Controls, Home and Open Documents | Accepted, revised by ADR-0321 and ADR-0340 |
| [0320](0320-a-note-has-a-stable-bundle-identity.md) | A Note Has a Stable Bundle Identity and a Display Title | Accepted, revised by ADR-0322 |
| [0321](0321-home-is-the-last-first-level-destination.md) | Home Is the Last First-Level Destination | Superseded by ADR-0340 |
| [0322](0322-metadata-does-not-cut-the-document.md) | Metadata Does Not Cut the Document | Accepted |
| [0323](0323-document-information-is-an-editable-margin.md) | Document Information Is an Editable Margin | Superseded in part by ADR-0330 |
| [0324](0324-evidence-cards-share-one-compact-shell.md) | Evidence Cards Share One Compact Shell | Accepted, revised by ADR-0327 and superseded in part by ADR-0330 |
| [0325](0325-document-outline-lives-in-the-rail-and-evidence-has-one-margin.md) | A Document's Outline Lives in the Rail, and Evidence Has One Margin | Accepted, revised by ADR-0326 and superseded in part by ADR-0330 |
| [0326](0326-canvas-is-deleted-and-evidence-uses-point-or-segment-anchors.md) | Canvas Is Deleted, and Evidence Uses Point or Segment Anchors | Accepted, revised by ADR-0327 and superseded in part by ADR-0330 |
| [0327](0327-evidence-uses-shared-identity-without-connectors.md) | Evidence Uses Shared Identity, Not Drawn Connectors | Accepted, superseded in part by ADR-0330 |
| [0328](0328-notes-and-adopted-org-files-share-one-catalog.md) | Notes and Adopted Org Files Share One Catalog | Accepted |
| [0329](0329-live-preview-projects-two-stable-faces.md) | Live Preview Projects Two Stable Faces | Superseded by ADR-0331 |
| [0330](0330-document-information-stays-inline-org-source.md) | Document Information Stays Inline as Editable Org Source | Accepted, revised by ADR-0331, ADR-0335 and ADR-0337 |
| [0331](0331-the-editor-has-one-projection-over-an-incremental-structure.md) | The Editor Has One Projection Over an Incremental Structure | Accepted, revised by ADR-0334 and ADR-0337 |
| [0332](0332-unseen-lines-keep-the-body-rhythm.md) | Unseen Lines Keep the Body Rhythm | Accepted |
| [0333](0333-slow-documents-show-their-shape.md) | Slow Documents Show Their Shape | Accepted |
| [0334](0334-authored-blank-lines-own-heading-rhythm.md) | Authored Blank Lines Own Heading Rhythm | Accepted |
| [0335](0335-all-org-source-ranges-share-one-disclosure.md) | All Org Source Ranges Share One Disclosure | Accepted, revised by ADR-0337 |
| [0336](0336-the-fold-gutter-can-stay-visible.md) | The Fold Gutter Can Stay Visible | Accepted, revised by ADR-0337 |
| [0337](0337-source-blocks-fold-at-their-opener.md) | Source Blocks Have One Rounded Frame and One Disclosure | Accepted |
| [0338](0338-heading-hierarchy-uses-scale-and-prefix-width.md) | Heading Hierarchy Uses Type Scale and Prefix Width | Accepted |
| [0339](0339-the-rail-outline-uses-one-spine.md) | The Rail Outline Uses One Spine | Accepted |
| [0340](0340-the-application-mark-is-the-configurable-home.md) | The Application Mark Is the Configurable Home | Accepted |
| [0341](0341-interaction-states-are-shared-recipes-not-local-choices.md) | Interaction States Are Shared Recipes, Not Local Choices | Accepted |
| [0342](0342-system-destinations-and-page-archetypes-own-navigation-and-layout.md) | System Destinations and Page Archetypes Own Navigation and Layout | Accepted |
| [0343](0343-the-journal-is-one-continuous-writing-surface.md) | The Journal Is One Continuous Writing Surface | Accepted |
| [0344](0344-a-note-write-that-does-not-land-says-so.md) | A Note Is Written When the Page Leaves, and a Failed Write Says So | Accepted |
| [0345](0345-the-journal-stream-is-one-codemirror-document.md) | The Journal Stream Is One CodeMirror Document Over Many Files | Accepted, revised by ADR-0346 and ADR-0347 |
| [0346](0346-the-journal-separates-mapping-from-presentation.md) | The Journal Separates Mapping From Presentation | Accepted, revised by ADR-0347 and ADR-0348 |
| [0347](0347-the-journal-projects-source-and-updates-structure-by-effect.md) | The Journal Projects Source and Updates Structure by Effect | Accepted |
| [0348](0348-the-journal-keeps-time-and-appending-on-one-axis.md) | The Journal Keeps Time and Appending on One Axis | Accepted |
| [0349](0349-the-free-editor-reads-and-writes-org-only.md) | The Free Editor Reads and Writes Org Only | Accepted |

## Pending

**This file is the index of decisions, not of work.** A record that has not been
written yet is listed here only when somebody has decided *what* to decide; what
is decided but not built is tracked in
[`../../product/zh-cn/backlog.md`](../../product/zh-cn/backlog.md), which is the
register the goal is planned from — one row per idea, with its state (待决策 /
已决定未实施 / 无记录 / 明确不做), the record it rests on, and what done looks
like.

The old list of "recommended records" that used to stand here was written before
this directory existed and had gone stale: of the seven it named, `ADR-0002`–`0007`
are all accepted, and the first one — an orchestrator runtime on "Node + BullMQ" —
was **never written up as a record**, because the orchestrator is not what this
product turned out to need (there is no such process). The plugin capability
model, the sync architecture and the security baseline have been decided
(`ADR-0003`, `ADR-0004`, `ADR-0005`).

## Template

```markdown
# ADR-XXXX: Title

* Status: Proposed | Accepted | Superseded by ADR-XXXX
* Date: YYYY-MM-DD
* Deciders:
* Scope:

## Context
## Decision
## Consequences
## Alternatives considered
## Compliance
```
