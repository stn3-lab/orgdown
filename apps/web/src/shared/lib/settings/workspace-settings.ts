import {
  DEFAULT_CAPTURE_SHORTCUTS,
  DEFAULT_JOURNAL_GRANULARITY,
  isJournalGranularity,
  readActivityCapture,
  readContextCapture,
  readCaptureShortcuts,
  readTranscriberChoice,
  SETTINGS_FILE,
  tagNameFrom,
  type CaptureShortcuts,
  type JournalGranularity,
  type TranscriberChoice,
} from '@orgdown/orgdown-core';
import {
  DEFAULT_EXPORT_LAYOUT,
  parseExportLayout,
  type ExportLayout,
} from '@orgdown/orgdown-export';
import type { StoragePort } from '@/shared/lib/storage';
import { isAppearancePreference, type AppearancePreference } from './appearance';
import {
  DEFAULT_INTERFACE_THEME,
  isInterfaceThemeId,
  type InterfaceThemeId,
} from '@/shared/theme/interface-theme';
import {
  DEFAULT_DEADLINE_WARNING_DAYS,
  parseDeadlineWarningDays,
} from './deadline-warning';
import { DEFAULT_EDITOR_MODE, isEditorMode, type EditorMode } from './editor-mode';
import { DEFAULT_RENDER_VALUES, isRenderValues } from './render-values';
import {
  DEFAULT_SOURCE_FRAME_STYLE,
  isSourceFrameStyle,
  type SourceFrameStyle,
} from './source-frame-style';
import {
  DEFAULT_HEADING_INDENT,
  isHeadingIndent,
  type HeadingIndent,
} from './heading-indent';
import {
  DEFAULT_METADATA_DISPLAY,
  isMetadataDisplay,
  type MetadataDisplay,
} from './metadata-display';
import { DEFAULT_PREVIEW_MODE, isPreviewMode, type PreviewMode } from './preview-mode';
import {
  DEFAULT_INSIGHT_BUDGET,
  parseInsightBudget,
  type InsightBudget,
} from './insight-budget';
import { isNotesSort, type NotesSort } from './notes-sort';
import { DEFAULT_READING_WIDTH, isReadingWidth, type ReadingWidth } from './reading-width';
import { DEFAULT_TEXT_SIZE, isTextSize, type TextSize } from './text-size';
import {
  CALENDAR_SOURCE_KEYS,
  parseCalendarSources,
  type CalendarSourceKey,
} from './calendar-sources';
import {
  DEFAULT_JOURNAL_MOMENT_WINDOW_MINUTES,
  parseJournalMomentWindowMinutes,
  type JournalMomentWindowMinutes,
} from './journal-moment-window';

/*
 * The path and the granularity rule belong to the workspace contract, not to
 * this application, because the bridge and the desktop shell read the same file
 * (`ADR-0012`). They are re-exported so callers keep importing from here.
 */
export { SETTINGS_FILE };

/**
 * Workspace configuration, stored beside the content rather than in it.
 *
 * ADR-0002 keeps configuration on its own carrier: it is not user knowledge, so
 * it does not belong in a `.org` file, but it does belong to the workspace so it
 * travels with the directory.
 */
export interface WorkspaceSettings {
  /** How often the journal starts a new file. */
  readonly journalGranularity: JournalGranularity;
  /**
   * Local agent used for AI work, or `null` to let the bridge decide.
   *
   * The workspace owns this choice because it is about the user's material:
   * one workspace may be note-taking with Codex while another is drafting with
   * Claude. The bridge answers which of them exist (`ADR-0008`).
   */
  readonly preferredAgent?: string | null;
  /**
   * Whether a capture is quietly offered tags (`F-IA-002`).
   *
   * Off by default: unattended intelligence has to be asked for. When it is on,
   * the capture loop stays the same — the entry lands first, and suggestions
   * appear beside it if the agent has any.
   */
  readonly suggestTagsOnCapture?: boolean;
  /**
   * Whether the workspace may ask the user's agent about entries nobody has
   * asked about yet, while the application is open (`F-IA-002`, `ADR-0158`).
   *
   * Off by default, and a switch of its own rather than part of the one above:
   * "suggest after a capture" is a reaction to something the user just did,
   * while this spends their agent on its own initiative, a few entries at a
   * time. The answers are parked beside the workspace, and **nothing is written
   * into the notes** until the user accepts a chip (`ADR-0036`).
   */
  readonly quietSuggestions?: boolean;
  /**
   * Whether the context capture may look at the clipboard (`F-CI-004.5`).
   *
   * Off by default and opted into here, because a clipboard holds whatever the
   * user last copied — passwords included. When it is on, the clipboard is read
   * only when the context shortcut is pressed, and the box says where the text
   * came from so the answer is never a surprise.
   */
  readonly clipboardCapture?: boolean;
  /**
   * Whether the desktop shell records which application is in front
   * (`F-TPM-007` US4, `ADR-0152`).
   *
   * Off by default, and off in a browser whatever this says: only the shell can
   * see another application. When it is on, raw samples land in
   * `.orgdown/activity/` beside the workspace, they keep for a month, and
   * **nothing of it is written into the user's files** until a stretch is
   * confirmed in the clock dialog. Off means nothing is sampled at all.
   */
  readonly activityCapture?: boolean;
  /**
   * Light, dark, or whatever the system is doing.
   *
   * Stored with the workspace so it travels with the notes; the device-specific
   * resolution is cached separately (see `appearance.ts`).
   */
  readonly appearance?: AppearancePreference;
  /**
   * The interface's visual language, independent of light or dark.
   *
   * This is separate from `appearance` and from `exportLayout.theme`: one
   * decides the material and geometry, one decides light/dark, and the last
   * decides how exported documents look.
   */
  readonly interfaceTheme?: InterfaceThemeId;
  /**
   * How the journal stream is sectioned while reading (`F-OE-004`).
   *
   * A reading habit, not a storage one: the files keep their granularity either
   * way, and folding folds whatever a section is.
   */
  readonly groupEntriesBy?: 'day' | 'month';
  /**
   * How close two records must be written to read as one moment.
   *
   * A reading habit, like grouping: the files keep every record, and changing
   * this only changes where the stream gives the same moment one clock.
   */
  readonly journalMomentWindowMinutes?: JournalMomentWindowMinutes;
  /**
   * How the note list is laid out (`F-OE-005`).
   *
   * A reading habit, like the journal's grouping: a list is for finding a note
   * by name, a card grid is for seeing what is in the workspace. Stored with the
   * workspace so it travels with the notes rather than with the machine.
   */
  readonly notesLayout?: NotesLayout;
  /**
   * How the note list is ordered (`F-OE-005`).
   *
   * A reading habit like the layout: by name for finding one, by "what I
   * touched last" for coming back to work. Defaults to name, because that is
   * what the list has always been and a list that reorders itself when the
   * carrier learns to tell time would be a surprise.
   */
  readonly notesSort?: NotesSort;
  /**
   * The notes that were open, in the order their tabs stood (`F-OE-005` US1).
   *
   * A session is a place somebody was working, so it travels with the workspace
   * the way the layouts do: reopen the folder on another machine and the
   * documents you had open are the documents you had open. Slugs, not paths —
   * a note is addressed by its name everywhere else in the application.
   */
  readonly openTabs?: readonly string[];
  /**
   * Which of those tabs was in front.
   *
   * `null` when nothing was open: a workspace nobody has opened a note in starts
   * at its own address (the timeline), which is not the same state.
   */
  readonly activeTab?: string | null;
  /**
   * The notes this workspace pins (`F-OE-005` US-OE-005.8).
   *
   * A favourite is a fact about the **workspace**, not about a tab: the reader
   * decides that a handful of documents are the ones this folder is about, and
   * they are drawn at the head of the tab strip and grouped under 「固定」 in the
   * notes list. In pin order, because "the order I put them in" is a decision
   * the reader can see and re-make, while any order we derived would be ours.
   */
  readonly pinnedNotes?: readonly string[];
  /**
   * The notes that were closed, most recent first (`F-OE-005` AC-OE-005.5).
   *
   * A short memory of what somebody just shut, so the switcher and one chord can
   * give it back — the answer VS Code calls "Reopen closed editor" (`⇧⌘T`, R72).
   * It lives beside the open tabs because it is the same kind of fact: a session
   * the workspace remembers, not content (`ADR-0002`).
   */
  readonly recentlyClosed?: readonly string[];
  /**
   * How the task list is laid out (`F-TPM-003`).
   *
   * The same habit as the note list's layout, on the other list: a list is for
   * working through what is next, a board is for seeing where everything is
   * standing. It is one setting rather than two lists, because the board shows
   * the list that is already open — arranged by state instead of by date.
   */
  readonly tasksLayout?: TasksLayout;
  /**
   * Where the chat lives (`F-IA-009`, `ADR-0026`).
   *
   * - `dock` — a right-hand panel, opened with `⌘I` from anywhere, and the start
   *   address stays the timeline;
   * - `home` — the start address *is* the chat, with the caret already in the
   *   box, and the dock still available on the other pages;
   * - `off` — no chat at all, because a chat nobody asked for makes the window
   *   smaller for nothing.
   */
  readonly chatPlacement?: ChatPlacement;
  /**
   * What the start address opens on (`ADR-0280`).
   *
   * - `resume` — wherever the reader left off: the note that was in front, else
   *   the timeline. This is what the start address has always meant
   *   (`AC-OE-005.4`), so it is the default;
   * - `journal` — always the timeline, for a reader whose first act of the day
   *   is to write rather than to return to what was open.
   *
   * It is the workspace's rather than the device's, like the other choices
   * about where things live: a workspace used for drafting may open on the
   * timeline while another, used for reading, resumes.
   */
  readonly startup?: StartupPlacement;
  /**
   * How exported documents look and print (`F-OI-002`).
   *
   * Beside the notes rather than in the browser, because an export is the
   * user's material leaving the workspace: the theme they chose for it should
   * travel with the workspace the way the granularity does.
   */
  readonly exportLayout?: ExportLayout;
  /**
   * Global capture chords the desktop shell registers (`F-CI-004`, `ADR-0012`).
   *
   * The shell is what reads them, but they live with the workspace's other
   * settings so the choice travels with the notes. They are parsed and written
   * here as well, so editing anything else in the settings does not quietly
   * delete them — a workspace whose chords vanished would silently fall back to
   * the defaults.
   */
  readonly captureShortcuts?: CaptureShortcuts;
  /**
   * Whether a capture may record what was in front (`F-CI-004` AC5).
   *
   * On by default. Off is not a hidden preference: the desktop shell releases
   * the *global* context chord entirely, so no key can put the application that
   * happened to be in front into a file (`ADR-0012` §7). The in-application
   * chord is a deliberate act inside the workspace and records the entry the
   * selection came from, which is the user's own material rather than their
   * screen, so it is not what this switch governs.
   */
  readonly contextCapture?: boolean;
  /**
   * Queries the user named and kept (`F-OE-014` US14.9).
   *
   * Stored with the workspace rather than in the browser: a view is a way of
   * looking at these notes, so it belongs with them. The rail lists them, and
   * opening one is a search — the same search the box runs, so a view can never
   * mean something the query language cannot say.
   */
  readonly savedQueries?: readonly SavedQuery[];
  /**
   * Rules that tag what they match, as it is captured (`F-IA-002` US-IA-002.4).
   *
   * A rule is a **query the user already knows how to write** plus the tags to
   * add when it answers yes — no second language, and the engine behind it is
   * the search box's own. They live with the workspace because they are about
   * these notes: carry the folder to another machine and the same rule is
   * looking at the same material.
   *
   * The alternative was a prompt to an agent per capture, which is a judgement
   * asked of a model; this is a decision the user already made in writing, so
   * the program may carry it out (`ADR-0036` in reverse: what is written down
   * is the user's own act).
   */
  readonly tagRules?: readonly TagRule[];
  /**
   * Which sources the calendar draws (`F-OI-006`).
   *
   * Apple's calendar list, in this product's vocabulary: the four things a day
   * holds can be switched on and off, and the choice stays with the workspace
   * because it is a way of looking at these notes rather than a habit of the
   * machine.
   */
  readonly calendarSources?: readonly CalendarSourceKey[];
  /**
   * The calendar feed the user subscribed to (`F-OI-006`, `ADR-0037`).
   *
   * One address, held as the user typed it: this is the workspace's link to
   * somebody else's calendar, and the events it carries are never written into
   * the files. `null` means nothing is subscribed, which is the state the
   * calendar starts in.
   */
  readonly calendarFeedUrl?: string | null;
  /**
   * The speech-to-text program this workspace uses (`F-CI-005`, `ADR-0164`).
   *
   * The choice lives with the notes rather than in the application, and the
   * bridge reads the same file: somebody who installed the application can set
   * it in a dialog instead of exporting an environment variable before
   * launching it. `null` means nothing is chosen — which is not "run something",
   * because a guessed program fails where nobody is looking (`ADR-0008`).
   *
   * The trade, stated in the record: a program is a fact about a machine, so a
   * workspace carried to a laptop without it fails with the command named.
   */
  readonly transcriber?: TranscriberChoice | null;
  /**
   * Which conversation the chat had open (`F-IA-009`, `ADR-0040`).
   *
   * A habit of the interface rather than part of the notes, so it lives here
   * beside the other reading preferences. The conversations themselves live in
   * `.orgdown/ai/chats/`, one file each — this is only which one to show.
   */
  readonly currentChatId?: string | null;
  /**
   * Whether a deadline that has come round is said out loud (`F-TPM-001`,
   * `ADR-0042`).
   *
   * On by default: knowing that today is the day is what a task list is for. It
   * can be turned off, because a product that cannot be told to stop reminding
   * is one people stop keeping promises in.
   */
  readonly remindDueItems?: boolean;
  /**
   * How many days ahead a deadline is counted down on the list (`F-TPM-001`).
   *
   * Org's `org-deadline-warning-days`, and Org's default: fourteen. `0` means
   * "do not count down", which is how somebody who wants dates and nothing else
   * says so.
   */
  readonly deadlineWarningDays?: number;
  /**
   * How many suggestions of each kind to offer, and which kinds at all
   * (`F-IA-005` AC32).
   *
   * Zero for a kind means this application stops making that kind of
   * suggestion: the surface is not drawn, and the two that would ask the user's
   * own agent do not ask. Absent means what each kind did before this setting
   * existed (`insight-budget.ts`).
   */
  readonly insights?: InsightBudget;
  /**
   * How an embedded video is drawn before anybody asks for it (`F-OE-006` AC9).
   *
   * `card` never fetches anything until it is pressed; `inline` plays straight
   * away, which is a request to the provider the moment the note opens. Card by
   * default, for the reason this application is local-first at all.
   */
  readonly previewMode?: PreviewMode;
  /**
   * How Org's syntax is drawn while the text is being edited (`ADR-0044`).
   *
   * Live preview brings an element's syntax back while the caret is inside it;
   * line preview brings the caret's whole line back; source mode shows the file.
   * The reading surfaces are unaffected either way — they were already the mode
   * with nothing to edit.
   */
  readonly editorMode?: EditorMode;
  /**
   * Whether the editor's fold chevrons stay visible instead of appearing only
   * while the pointer is over their gutter.
   *
   * Off by default because a permanent icon column competes with the writing.
   * People who arrange long outlines repeatedly can ask for it to stay visible.
   */
  readonly alwaysShowFoldGutter?: boolean;
  /**
   * Whether the editor draws its left margin.
   *
   * The gutter holds fold chevrons and block drag handles. Turning it off keeps
   * keyboard folding and in-document disclosure controls available while giving
   * the writing the full content width.
   */
  readonly showEditorGutter?: boolean;
  /**
   * Whether headings and their sections move right with their Org level.
   *
   * `by-level` gives each nested section one body-content cell of horizontal
   * space. `flat` keeps every heading and paragraph on one axis while leaving
   * the stars in editing state, so the file still says what the structure is.
   */
  readonly headingIndent?: HeadingIndent;
  /**
   * How the frame around expanded frontmatter, drawers and blocks is drawn.
   *
   * The default is dashed: it keeps source furniture quieter than the writing
   * it surrounds. Solid remains available for readers who want a firmer edge.
   */
  readonly sourceFrameStyle?: SourceFrameStyle;
  /**
   * Whether live preview draws Org's values as shapes (`ADR-0257`).
   *
   * `editorMode` decides how much of the *file* is on screen; this decides
   * whether the things a line carries — a state, a priority, a tag list, a
   * moment — are drawn as what they mean rather than as they are spelled. Off by
   * default, because a value is information and a surface that redraws it is
   * deciding the reader may not see the spelling (`ADR-0044` §3). Only the
   * surfaces that show a document read it: the timeline, the note page and the
   * editor inside them.
   */
  readonly renderValues?: boolean;
  /**
   * A retired document-information display preference.
   *
   * @deprecated Document information is always inline Org source (`ADR-0330`).
   * The field remains so settings files written by older versions still load.
   */
  readonly metadataDisplay?: MetadataDisplay;
  /**
   * How wide a document is allowed to be (`ADR-0059`).
   *
   * A property of the reader, not of the window: a wide screen should not mean
   * a line nobody can follow. Only the surfaces that show a document read it —
   * the timeline and the note page — so a grid of cards keeps the width its own
   * layout needs.
   */
  readonly readingWidth?: ReadingWidth;
  /**
   * How large the text of a document is (`ADR-0059`).
   *
   * The document, not the interface: the reading surface and the editor read
   * one variable, and chrome keeps its own sizes, so "bigger text" does not
   * enlarge every dialog with it.
   */
  readonly textSize?: TextSize;
}

/** A query the user named. */
export interface SavedQuery {
  /** What the rail shows. */
  readonly name: string;
  /** The query itself, exactly as it would be typed into the search box. */
  readonly query: string;
  /**
   * The order this view's results are read in (`F-OE-014`).
   *
   * Absent means "the way the files came" — the same order an ad-hoc search
   * shows — so a view saved before this field existed keeps working, and so does
   * one whose author never thought about it.
   */
  readonly sort?: SavedQuerySort;
  /**
   * How much of the calendar one section of this view holds.
   *
   * Absent means the workspace's own reading habit (`groupEntriesBy`), which is
   * what a search box that is not a view uses.
   */
  readonly group?: SavedQueryGroup;
}

/**
 * How a view orders its results (`F-OE-014`).
 *
 * `document` is the order the files themselves are in — newest bucket first —
 * which is what a search shows; `oldest` reads a view built for review; `title`
 * reads one built to be browsed.
 */
export type SavedQuerySort = 'document' | 'oldest' | 'title';

/** How much of the calendar one section of a view holds. */
export type SavedQueryGroup = 'day' | 'month';

/**
 * A rule that tags what it matches (`F-IA-002` US-IA-002.4, US-IA-002.6).
 *
 * Two halves, and both are the user's: the **condition** is a query, written the
 * way a search is written, and the **act** is a list of tags to add when it
 * answers yes. Nothing else, for now — a rule cannot rewrite text, remove a tag
 * or reach the network, because a rule that can undo somebody's judgement is a
 * different decision from one that adds a word they chose.
 */
export interface TagRule {
  /** What the list and the notice call it. */
  readonly name: string;
  /**
   * The condition, in the query language the search box speaks (`F-OE-014`).
   *
   * Empty is not a wildcard: a rule that says nothing has not asked for
   * anything, so it is dropped when the file is read.
   */
  readonly query: string;
  /**
   * Bare tag names to add, without the `#`.
   *
   * Normalised on the way in and on the way out, so what the settings file
   * holds is what gets written into a note.
   */
  readonly add: readonly string[];
  /**
   * Whether the rule is running.
   *
   * Absent means yes: writing a rule is asking for it to work. An `enabled:
   * false` is kept in the file rather than deleted, so a rule that is turned off
   * keeps its condition and its tags for the day it is turned back on.
   */
  readonly enabled?: boolean;
}

/** The orders a view may ask for, for the two readers of this field. */
export const SAVED_QUERY_SORTS: readonly SavedQuerySort[] = ['document', 'oldest', 'title'];

/** The section sizes a view may ask for. */
export const SAVED_QUERY_GROUPS: readonly SavedQueryGroup[] = ['day', 'month'];

/** Whether a value is an order a view may ask for. */
export const isSavedQuerySort = (value: unknown): value is SavedQuerySort =>
  typeof value === 'string' && SAVED_QUERY_SORTS.includes(value as SavedQuerySort);

/** Whether a value is a section size a view may ask for. */
export const isSavedQueryGroup = (value: unknown): value is SavedQueryGroup =>
  typeof value === 'string' && SAVED_QUERY_GROUPS.includes(value as SavedQueryGroup);

/** Longest name kept; a row in a rail is not a document. */
const SAVED_QUERY_NAME_LIMIT = 40;

/**
 * Reads a list of note names out of a configuration document.
 *
 * Blank names and repeats are dropped rather than repaired: a list of notes with
 * no name in it cannot be drawn, and the same note twice is two rows for one
 * file. Nothing is a list, and so is a field of the wrong type: a workspace that
 * says nothing has no tabs open and no notes pinned, which is a different state
 * from one that says the list is empty — the same answer here, since neither has
 * anything to show.
 *
 * The open tabs and the pinned notes are the same kind of list, so they are read
 * the same way: two readers would be two sets of rules about repeats.
 *
 * @param value - The raw field.
 * @returns The note slugs, in order.
 */
export const parseNoteSlugs = (value: unknown): readonly string[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set<string>();
  const slugs: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') {
      continue;
    }
    const slug = entry.trim();
    if (slug === '' || seen.has(slug)) {
      continue;
    }
    seen.add(slug);
    slugs.push(slug);
  }
  return slugs;
};

/**
 * Reads the saved queries out of a configuration document.
 *
 * Malformed entries are dropped rather than repaired: a view whose name is
 * missing cannot be listed, and inventing one would put a row in the rail the
 * user never made.
 *
 * @param value - The raw `savedQueries` field.
 * @returns The queries that are usable.
 */
const parseSavedQueries = (value: unknown): readonly SavedQuery[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((entry): SavedQuery[] => {
    if (typeof entry !== 'object' || entry === null) {
      return [];
    }
    const record = entry as {
      readonly name?: unknown;
      readonly query?: unknown;
      readonly sort?: unknown;
      readonly group?: unknown;
    };
    if (typeof record.name !== 'string' || typeof record.query !== 'string') {
      return [];
    }

    const name = record.name.trim();
    const query = record.query.trim();
    if (name === '' || query === '') {
      return [];
    }
    /*
     * An order or a section size nobody recognises is dropped rather than
     * repaired: a view that says "sort by whatever" has not asked for anything,
     * and the default is exactly that.
     */
    return [
      {
        name: name.slice(0, SAVED_QUERY_NAME_LIMIT),
        query,
        ...(isSavedQuerySort(record.sort) ? { sort: record.sort } : {}),
        ...(isSavedQueryGroup(record.group) ? { group: record.group } : {}),
      },
    ];
  });
};

/** Longest rule name kept; a row in a list is not a document. */
const TAG_RULE_NAME_LIMIT = 40;

/**
 * How many tags one rule may add.
 *
 * A rule is meant to answer "this belongs with the others like it", and eight
 * tags is already a taxonomy. The cap exists because a file can be hand-edited,
 * and a rule that stamps twenty tags on every capture is not one anybody meant
 * to write.
 */
export const MAX_RULE_TAGS = 8;

/**
 * Normalises the tags a rule may add.
 *
 * One rule for the file and for the dialog that writes it: `tagNameFrom` strips
 * what a person types around a tag (`#`, a trailing colon, spaces), repeats
 * collapse, blank names fall away, and the list is capped. What the field shows
 * and what the settings file keeps are therefore the same list, which is what
 * makes the count in the dialog honest.
 *
 * @param values - Tag names as written, with or without their punctuation.
 * @returns The tags to keep, in the order they were given.
 */
export const normaliseRuleTags = (values: readonly string[]): readonly string[] => {
  const tags: string[] = [];
  for (const value of values) {
    if (typeof value !== 'string' || tags.length >= MAX_RULE_TAGS) {
      continue;
    }
    const tag = tagNameFrom(value);
    if (tag !== '' && !tags.includes(tag)) {
      tags.push(tag);
    }
  }
  return tags;
};

/**
 * Reads the tagging rules out of a configuration document.
 *
 * Malformed entries are dropped rather than repaired, as the saved queries are:
 * a rule with no condition would match everything, and a rule with no tags would
 * do nothing, so neither is a rule the user asked for. Tag names are normalised
 * through `tagNameFrom` — the same function the write path uses — so a file that
 * says `#会议` and one that says `会议` mean the same rule.
 *
 * @param value - The raw `tagRules` field.
 * @returns The rules that are usable, in the order they will run.
 */
export const parseTagRules = (value: unknown): readonly TagRule[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((entry): TagRule[] => {
    if (typeof entry !== 'object' || entry === null) {
      return [];
    }
    const record = entry as {
      readonly name?: unknown;
      readonly query?: unknown;
      readonly add?: unknown;
      readonly enabled?: unknown;
    };
    if (
      typeof record.name !== 'string' ||
      typeof record.query !== 'string' ||
      !Array.isArray(record.add)
    ) {
      return [];
    }

    const name = record.name.trim();
    const query = record.query.trim();
    const tags = normaliseRuleTags(record.add.filter((entry): entry is string => typeof entry === 'string'));
    if (name === '' || query === '' || tags.length === 0) {
      return [];
    }

    return [
      {
        name: name.slice(0, TAG_RULE_NAME_LIMIT),
        query,
        add: tags,
        ...(record.enabled === false ? { enabled: false } : {}),
      },
    ];
  });
};

/** The layouts the note list can be shown in. */
export type NotesLayout = 'list' | 'grid';

/** Every layout, for validation and for the toggle. */
export const NOTES_LAYOUTS: readonly NotesLayout[] = ['list', 'grid'];

/** Narrows a value to a layout. */
const isNotesLayout = (value: unknown): value is NotesLayout =>
  typeof value === 'string' && (NOTES_LAYOUTS as readonly string[]).includes(value);

/** The layouts the task list can be shown in (`F-TPM-003`). */
export type TasksLayout = 'list' | 'board';

/** Every task layout, for validation and for the toggle. */
export const TASKS_LAYOUTS: readonly TasksLayout[] = ['list', 'board'];

/** Narrows a value to a task layout. */
const isTasksLayout = (value: unknown): value is TasksLayout =>
  typeof value === 'string' && (TASKS_LAYOUTS as readonly string[]).includes(value);

/** Where the chat lives in the window (`F-IA-009`). */
export type ChatPlacement = 'off' | 'dock' | 'home';

/** Every placement, for validation and for the setting. */
export const CHAT_PLACEMENTS: readonly ChatPlacement[] = ['dock', 'home', 'off'];

/** Narrows a value to a placement. */
const isChatPlacement = (value: unknown): value is ChatPlacement =>
  typeof value === 'string' && (CHAT_PLACEMENTS as readonly string[]).includes(value);

/** What the start address opens on (`ADR-0280`). */
export type StartupPlacement = 'resume' | 'journal';

/** Every startup placement, for validation and for the setting. */
export const STARTUP_PLACEMENTS: readonly StartupPlacement[] = ['resume', 'journal'];

/** Narrows a value to a startup placement. */
export const isStartupPlacement = (value: unknown): value is StartupPlacement =>
  typeof value === 'string' && (STARTUP_PLACEMENTS as readonly string[]).includes(value);

/**
 * Reads the subscribed feed address.
 *
 * The address is kept as the user wrote it. The rules that matter are checked
 * where a fetch happens (`apps/api/src/calendar/feed.ts`), because a settings
 * file that refused to open over a typo in a URL would be a worse failure than a
 * URL that fails to load. An emptied field means nothing is subscribed.
 *
 * @param value - The raw `calendarFeedUrl` field.
 * @returns The address, or `null` when there is none.
 */
export const parseFeedUrl = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;

/** Settings used until the workspace provides its own. */
/*
 * `as const` so the shape is also usable as a fallback value: with
 * `exactOptionalPropertyTypes`, reading an optional field off a widened object
 * yields `T | undefined`, which is not a valid value for `T`.
 */
export const DEFAULT_WORKSPACE_SETTINGS = {
  journalGranularity: DEFAULT_JOURNAL_GRANULARITY,
  preferredAgent: null,
  suggestTagsOnCapture: false,
  quietSuggestions: false,
  clipboardCapture: false,
  /*
   * Dark by default: it is the appearance the product is designed in, and a
   * light machine should still open the app the way it was meant to look.
   * "Follow the system" stays available for anyone who prefers it.
   */
  appearance: 'dark',
  interfaceTheme: DEFAULT_INTERFACE_THEME,
  groupEntriesBy: 'day',
  journalMomentWindowMinutes: DEFAULT_JOURNAL_MOMENT_WINDOW_MINUTES,
  notesLayout: 'list',
  notesSort: 'title',
  openTabs: [],
  activeTab: null,
  recentlyClosed: [],
  pinnedNotes: [],
  tasksLayout: 'list',
  chatPlacement: 'dock',
  startup: 'resume',
  exportLayout: DEFAULT_EXPORT_LAYOUT,
  captureShortcuts: DEFAULT_CAPTURE_SHORTCUTS,
  contextCapture: true,
  activityCapture: false,
  savedQueries: [],
  tagRules: [],
  calendarSources: CALENDAR_SOURCE_KEYS,
  calendarFeedUrl: null,
  transcriber: null,
  currentChatId: null,
  remindDueItems: true,
  deadlineWarningDays: DEFAULT_DEADLINE_WARNING_DAYS,
  insights: DEFAULT_INSIGHT_BUDGET,
  previewMode: DEFAULT_PREVIEW_MODE,
  editorMode: DEFAULT_EDITOR_MODE,
  alwaysShowFoldGutter: false,
  showEditorGutter: true,
  headingIndent: DEFAULT_HEADING_INDENT,
  sourceFrameStyle: DEFAULT_SOURCE_FRAME_STYLE,
  renderValues: DEFAULT_RENDER_VALUES,
  metadataDisplay: DEFAULT_METADATA_DISPLAY,
  readingWidth: DEFAULT_READING_WIDTH,
  textSize: DEFAULT_TEXT_SIZE,
} as const satisfies WorkspaceSettings;

/**
 * Parses settings, falling back to defaults for missing or corrupt input.
 *
 * A malformed configuration must never stop the workspace from opening: the
 * user's text is the source of truth, and settings are recoverable.
 *
 * @param text - Raw file contents, or `null` when the file does not exist.
 * @returns Validated settings.
 */
export const parseWorkspaceSettings = (text: string | null): WorkspaceSettings => {
  if (text === null) {
    return DEFAULT_WORKSPACE_SETTINGS;
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return DEFAULT_WORKSPACE_SETTINGS;
  }

  if (typeof raw !== 'object' || raw === null) {
    return DEFAULT_WORKSPACE_SETTINGS;
  }

  const record = raw as {
    readonly journalGranularity?: unknown;
    readonly preferredAgent?: unknown;
    readonly suggestTagsOnCapture?: unknown;
    readonly quietSuggestions?: unknown;
    readonly clipboardCapture?: unknown;
    readonly appearance?: unknown;
    readonly interfaceTheme?: unknown;
    readonly groupEntriesBy?: unknown;
    readonly journalMomentWindowMinutes?: unknown;
    readonly notesLayout?: unknown;
    readonly notesSort?: unknown;
    readonly openTabs?: unknown;
    readonly activeTab?: unknown;
    readonly pinnedNotes?: unknown;
    readonly recentlyClosed?: unknown;
    readonly tasksLayout?: unknown;
    readonly chatPlacement?: unknown;
    readonly startup?: unknown;
    readonly exportLayout?: unknown;
    readonly savedQueries?: unknown;
    readonly tagRules?: unknown;
    readonly calendarSources?: unknown;
    readonly calendarFeedUrl?: unknown;
    readonly currentChatId?: unknown;
    readonly remindDueItems?: unknown;
    readonly deadlineWarningDays?: unknown;
    readonly insights?: unknown;
    readonly previewMode?: unknown;
    readonly editorMode?: unknown;
    readonly alwaysShowFoldGutter?: unknown;
    readonly showEditorGutter?: unknown;
    readonly headingIndent?: unknown;
    readonly sourceFrameStyle?: unknown;
    readonly renderValues?: unknown;
    readonly metadataDisplay?: unknown;
    readonly readingWidth?: unknown;
    readonly textSize?: unknown;
  };
  const openTabs = parseNoteSlugs(record.openTabs);
  return {
    journalGranularity: isJournalGranularity(record.journalGranularity)
      ? record.journalGranularity
      : DEFAULT_WORKSPACE_SETTINGS.journalGranularity,
    preferredAgent: typeof record.preferredAgent === 'string' && record.preferredAgent !== ''
      ? record.preferredAgent
      : null,
    suggestTagsOnCapture:
      typeof record.suggestTagsOnCapture === 'boolean'
        ? record.suggestTagsOnCapture
        : DEFAULT_WORKSPACE_SETTINGS.suggestTagsOnCapture,
    quietSuggestions:
      typeof record.quietSuggestions === 'boolean'
        ? record.quietSuggestions
        : DEFAULT_WORKSPACE_SETTINGS.quietSuggestions,
    clipboardCapture:
      typeof record.clipboardCapture === 'boolean'
        ? record.clipboardCapture
        : DEFAULT_WORKSPACE_SETTINGS.clipboardCapture,
    appearance: isAppearancePreference(record.appearance)
      ? record.appearance
      : DEFAULT_WORKSPACE_SETTINGS.appearance,
    interfaceTheme: isInterfaceThemeId(record.interfaceTheme)
      ? record.interfaceTheme
      : DEFAULT_WORKSPACE_SETTINGS.interfaceTheme,
    groupEntriesBy:
      record.groupEntriesBy === 'month' || record.groupEntriesBy === 'day'
        ? record.groupEntriesBy
        : DEFAULT_WORKSPACE_SETTINGS.groupEntriesBy,
    journalMomentWindowMinutes: parseJournalMomentWindowMinutes(
      record.journalMomentWindowMinutes,
    ),
    notesLayout: isNotesLayout(record.notesLayout)
      ? record.notesLayout
      : DEFAULT_WORKSPACE_SETTINGS.notesLayout,
    notesSort: isNotesSort(record.notesSort)
      ? record.notesSort
      : DEFAULT_WORKSPACE_SETTINGS.notesSort,
    openTabs,
    /*
     * The tab in front has to be one of the tabs: a setting naming a note that
     * is not open would put the window in a state the strip cannot draw.
     */
    activeTab:
      typeof record.activeTab === 'string' && openTabs.includes(record.activeTab)
        ? record.activeTab
        : null,
    /*
     * A pin does not have to be open — that is the point of a favourite — so the
     * list is read on its own rather than checked against the tabs.
     */
    pinnedNotes: parseNoteSlugs(record.pinnedNotes),
    recentlyClosed: parseNoteSlugs(record.recentlyClosed),
    tasksLayout: isTasksLayout(record.tasksLayout)
      ? record.tasksLayout
      : DEFAULT_WORKSPACE_SETTINGS.tasksLayout,
    chatPlacement: isChatPlacement(record.chatPlacement)
      ? record.chatPlacement
      : DEFAULT_WORKSPACE_SETTINGS.chatPlacement,
    startup: isStartupPlacement(record.startup)
      ? record.startup
      : DEFAULT_WORKSPACE_SETTINGS.startup,
    exportLayout: parseExportLayout(record.exportLayout),
    // One rule for the chords, in the package that also reads it for the shell.
    captureShortcuts: readCaptureShortcuts(text),
    contextCapture: readContextCapture(text),
    activityCapture: readActivityCapture(text),
    savedQueries: parseSavedQueries(record.savedQueries),
    tagRules: parseTagRules(record.tagRules),
    calendarSources: parseCalendarSources(record.calendarSources),
    calendarFeedUrl: parseFeedUrl(record.calendarFeedUrl),
    // One reader for the transcriber, shared with the bridge that runs it
    // (`ADR-0164`) — a second parser here is how the app and the bridge start
    // disagreeing about what the same file says.
    transcriber: readTranscriberChoice(text),
    currentChatId:
      typeof record.currentChatId === 'string' && record.currentChatId.trim() !== ''
        ? record.currentChatId.trim()
        : null,
    remindDueItems:
      typeof record.remindDueItems === 'boolean'
        ? record.remindDueItems
        : DEFAULT_WORKSPACE_SETTINGS.remindDueItems,
    deadlineWarningDays: parseDeadlineWarningDays(record.deadlineWarningDays),
    insights: parseInsightBudget(record.insights),
    previewMode: isPreviewMode(record.previewMode)
      ? record.previewMode
      : DEFAULT_WORKSPACE_SETTINGS.previewMode,
    editorMode: isEditorMode(record.editorMode)
      ? record.editorMode
      : DEFAULT_WORKSPACE_SETTINGS.editorMode,
    alwaysShowFoldGutter:
      typeof record.alwaysShowFoldGutter === 'boolean'
        ? record.alwaysShowFoldGutter
        : DEFAULT_WORKSPACE_SETTINGS.alwaysShowFoldGutter,
    showEditorGutter:
      typeof record.showEditorGutter === 'boolean'
        ? record.showEditorGutter
        : DEFAULT_WORKSPACE_SETTINGS.showEditorGutter,
    headingIndent: isHeadingIndent(record.headingIndent)
      ? record.headingIndent
      : DEFAULT_WORKSPACE_SETTINGS.headingIndent,
    sourceFrameStyle: isSourceFrameStyle(record.sourceFrameStyle)
      ? record.sourceFrameStyle
      : DEFAULT_WORKSPACE_SETTINGS.sourceFrameStyle,
    renderValues: isRenderValues(record.renderValues)
      ? record.renderValues
      : DEFAULT_WORKSPACE_SETTINGS.renderValues,
    metadataDisplay: isMetadataDisplay(record.metadataDisplay)
      ? record.metadataDisplay
      : DEFAULT_WORKSPACE_SETTINGS.metadataDisplay,
    readingWidth: isReadingWidth(record.readingWidth)
      ? record.readingWidth
      : DEFAULT_WORKSPACE_SETTINGS.readingWidth,
    textSize: isTextSize(record.textSize) ? record.textSize : DEFAULT_WORKSPACE_SETTINGS.textSize,
  };
};

/**
 * Reads the workspace configuration.
 * @param storage - Workspace carrier.
 * @returns Validated settings.
 */
export const readWorkspaceSettings = async (storage: StoragePort): Promise<WorkspaceSettings> =>
  parseWorkspaceSettings(await storage.readText(SETTINGS_FILE));

/**
 * Writes the workspace configuration.
 * @param storage - Workspace carrier.
 * @param settings - Settings to persist.
 */
export const writeWorkspaceSettings = async (
  storage: StoragePort,
  settings: WorkspaceSettings,
): Promise<void> => {
  await storage.writeText(SETTINGS_FILE, `${JSON.stringify({ version: 1, ...settings }, null, 2)}\n`);
};
