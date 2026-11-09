import { describe, expect, it } from 'vitest';
import { DEFAULT_CAPTURE_SHORTCUTS } from '@orgdown/orgdown-core';
import { CALENDAR_SOURCE_KEYS } from './calendar-sources';
import { DEFAULT_INSIGHT_BUDGET } from './insight-budget';
import { DEFAULT_PREVIEW_MODE } from './preview-mode';
import { DEFAULT_EXPORT_LAYOUT } from '@orgdown/orgdown-export';
import { createMemoryStorage } from '@/shared/lib/storage';
import {
  DEFAULT_WORKSPACE_SETTINGS,
  parseWorkspaceSettings,
  readWorkspaceSettings,
  SETTINGS_FILE,
  writeWorkspaceSettings,
} from './workspace-settings';

describe('parseWorkspaceSettings', () => {
  it('returns defaults when the file is absent', () => {
    expect(parseWorkspaceSettings(null)).toEqual(DEFAULT_WORKSPACE_SETTINGS);
  });

  it('reads a known granularity', () => {
    expect(parseWorkspaceSettings('{"journalGranularity":"monthly"}')).toEqual({
      journalGranularity: 'monthly',
      preferredAgent: null,
      suggestTagsOnCapture: false,
      quietSuggestions: false,
      clipboardCapture: false,
      appearance: 'dark',
      interfaceTheme: 'mist',
      groupEntriesBy: 'day',
      notesLayout: 'list',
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
      deadlineWarningDays: 14,
      insights: DEFAULT_INSIGHT_BUDGET,
      previewMode: DEFAULT_PREVIEW_MODE,
      notesSort: 'title',
      openTabs: [],
      activeTab: null,
      pinnedNotes: [],
      recentlyClosed: [],
      editorMode: 'live',
      alwaysShowFoldGutter: false,
      showEditorGutter: true,
      headingIndent: 'by-level',
      sourceFrameStyle: 'dashed',
      renderValues: false,
      metadataDisplay: 'structured',
      readingWidth: 'comfortable',
      textSize: 'default',
      reviewReminder: null,
    });
  });

  it('keeps a review schedule, and refuses one it cannot read', () => {
    expect(parseWorkspaceSettings('{"reviewReminder":{"weekday":5,"hour":18}}').reviewReminder).toEqual(
      { weekday: 5, hour: 18 },
    );

    /*
     * A nudge that arrives on the wrong day is worse than one that does not
     * arrive, so a value we cannot read means "not asked for" rather than being
     * clamped into something the user did not choose.
     */
    expect(parseWorkspaceSettings('{"reviewReminder":{"weekday":9,"hour":18}}').reviewReminder).toBeNull();
    expect(parseWorkspaceSettings('{"reviewReminder":{"weekday":5}}').reviewReminder).toBeNull();
    expect(parseWorkspaceSettings('{"reviewReminder":"friday"}').reviewReminder).toBeNull();
  });

  it('reads the preferred local agent', () => {
    expect(parseWorkspaceSettings('{"preferredAgent":"claude"}')).toEqual({
      journalGranularity: 'weekly',
      preferredAgent: 'claude',
      suggestTagsOnCapture: false,
      quietSuggestions: false,
      clipboardCapture: false,
      appearance: 'dark',
      interfaceTheme: 'mist',
      groupEntriesBy: 'day',
      notesLayout: 'list',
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
      deadlineWarningDays: 14,
      insights: DEFAULT_INSIGHT_BUDGET,
      previewMode: DEFAULT_PREVIEW_MODE,
      notesSort: 'title',
      openTabs: [],
      activeTab: null,
      pinnedNotes: [],
      recentlyClosed: [],
      editorMode: 'live',
      alwaysShowFoldGutter: false,
      showEditorGutter: true,
      headingIndent: 'by-level',
      sourceFrameStyle: 'dashed',
      renderValues: false,
      metadataDisplay: 'structured',
      readingWidth: 'comfortable',
      textSize: 'default',
      reviewReminder: null,
    });
  });

  it('keeps the answer about drawing values as shapes, and refuses one it cannot read', () => {
    expect(parseWorkspaceSettings('{"renderValues":true}').renderValues).toBe(true);
    expect(parseWorkspaceSettings('{"renderValues":false}').renderValues).toBe(false);
    /*
     * A hand-written word is not an answer: the mode stays off rather than
     * switching on for a reason nobody can see.
     */
    expect(parseWorkspaceSettings('{"renderValues":"yes"}').renderValues).toBe(false);
    expect(parseWorkspaceSettings('{}').renderValues).toBe(false);
  });

  it('keeps the line-by-line preview mode, and refuses a mode it cannot read', () => {
    expect(parseWorkspaceSettings('{"editorMode":"line"}').editorMode).toBe('line');
    expect(parseWorkspaceSettings('{"editorMode":"live"}').editorMode).toBe('live');
    expect(parseWorkspaceSettings('{"editorMode":"source"}').editorMode).toBe('source');
    expect(parseWorkspaceSettings('{"editorMode":"typora"}').editorMode).toBe('live');
  });

  it('keeps the optional persistent fold gutter, and refuses a non-boolean answer', () => {
    expect(
      parseWorkspaceSettings('{"alwaysShowFoldGutter":true}').alwaysShowFoldGutter,
    ).toBe(true);
    expect(
      parseWorkspaceSettings('{"alwaysShowFoldGutter":"yes"}').alwaysShowFoldGutter,
    ).toBe(false);
  });

  it('keeps the chosen source frame treatment and starts dashed', () => {
    expect(parseWorkspaceSettings('{"sourceFrameStyle":"solid"}').sourceFrameStyle).toBe(
      'solid',
    );
    expect(parseWorkspaceSettings('{"sourceFrameStyle":"dashed"}').sourceFrameStyle).toBe(
      'dashed',
    );
    expect(parseWorkspaceSettings('{"sourceFrameStyle":"dotted"}').sourceFrameStyle).toBe(
      'dashed',
    );
    expect(parseWorkspaceSettings('{}').sourceFrameStyle).toBe('dashed');
  });

  it('keeps the optional editor gutter visible and refuses a non-boolean answer', () => {
    expect(parseWorkspaceSettings('{"showEditorGutter":false}').showEditorGutter).toBe(
      false,
    );
    expect(parseWorkspaceSettings('{"showEditorGutter":true}').showEditorGutter).toBe(
      true,
    );
    expect(parseWorkspaceSettings('{"showEditorGutter":"yes"}').showEditorGutter).toBe(
      true,
    );
    expect(parseWorkspaceSettings('{}').showEditorGutter).toBe(true);
  });

  it('keeps the chosen heading indentation and starts by level', () => {
    expect(parseWorkspaceSettings('{"headingIndent":"flat"}').headingIndent).toBe('flat');
    expect(parseWorkspaceSettings('{"headingIndent":"by-level"}').headingIndent).toBe(
      'by-level',
    );
    expect(parseWorkspaceSettings('{"headingIndent":"compact"}').headingIndent).toBe(
      'by-level',
    );
    expect(parseWorkspaceSettings('{}').headingIndent).toBe('by-level');
  });

  it('keeps the address of a subscribed calendar, trimmed', () => {
    expect(
      parseWorkspaceSettings('{"calendarFeedUrl":"  https://example.com/work.ics  "}')
        .calendarFeedUrl,
    ).toBe('https://example.com/work.ics');
  });

  it('reads an emptied feed field as nothing subscribed', () => {
    // The field is how a subscription is removed, so an empty string has to mean
    // "none" rather than "an address that happens to be empty".
    expect(parseWorkspaceSettings('{"calendarFeedUrl":""}').calendarFeedUrl).toBeNull();
    expect(parseWorkspaceSettings('{"calendarFeedUrl":42}').calendarFeedUrl).toBeNull();
  });

  it('reads the transcriber the workspace chose, and writes it back', async () => {
    /*
     * `ADR-0164`: the program is a workspace setting now, so somebody who
     * installed the application can name one without exporting an environment
     * variable. The **same reader** in `orgdown-core` is what the bridge runs
     * (`resolveTranscriber`), so this test is the app half of one rule.
     */
    expect(
      parseWorkspaceSettings(
        '{"transcriber":{"command":"  whisper-cli ","args":" -f {file} "}}',
      ).transcriber,
    ).toEqual({ command: 'whisper-cli', args: '-f {file}' });
    // Nothing named, or a shape nobody can run, is "not configured" — never a
    // program guessed at (`ADR-0012` §6).
    expect(parseWorkspaceSettings('{"transcriber":null}').transcriber).toBeNull();
    expect(parseWorkspaceSettings('{"transcriber":{"args":"{file}"}}').transcriber).toBeNull();
    expect(parseWorkspaceSettings('{"transcriber":{"command":"   "}}').transcriber).toBeNull();
    expect(parseWorkspaceSettings('{"transcriber":"whisper-cli"}').transcriber).toBeNull();

    const storage = createMemoryStorage({});
    await writeWorkspaceSettings(storage, {
      ...DEFAULT_WORKSPACE_SETTINGS,
      transcriber: { command: 'mlx_whisper', args: '{file}' },
    });
    await expect(readWorkspaceSettings(storage)).resolves.toMatchObject({
      transcriber: { command: 'mlx_whisper', args: '{file}' },
    });
  });

  it('reads the capture-time tag preference', () => {
    expect(parseWorkspaceSettings('{"suggestTagsOnCapture":true}').suggestTagsOnCapture).toBe(true);
    /*
     * The unattended half is a switch of its own (`ADR-0158`): reacting to a
     * capture and spending the user's agent in the background are different
     * promises, so one being on says nothing about the other.
     */
    expect(parseWorkspaceSettings('{"suggestTagsOnCapture":true}').quietSuggestions).toBe(false);
    expect(parseWorkspaceSettings('{"quietSuggestions":true}').quietSuggestions).toBe(true);
    expect(parseWorkspaceSettings('{"quietSuggestions":"yes"}').quietSuggestions).toBe(false);
    expect(parseWorkspaceSettings(null).quietSuggestions).toBe(false);
    // Off unless it says so: unattended intelligence is asked for, not assumed.
    expect(parseWorkspaceSettings('{"suggestTagsOnCapture":"yes"}').suggestTagsOnCapture).toBe(
      false,
    );
  });

  it('reads a tagging rule, and keeps the tags the write path will use', () => {
    const settings = parseWorkspaceSettings(
      '{"tagRules":[{"name":"会议跟进","query":"tag:会议","add":["#待跟进","待跟进"," ","跟进/客户"]}]}',
    );

    /*
     * `tagNameFrom` is the same function the write path answers to, so what the
     * file says and what lands in the note are one tag rather than two spellings
     * of it: `#待跟进` and `待跟进` are the same tag, and a blank is nothing.
     */
    expect(settings.tagRules).toEqual([
      { name: '会议跟进', query: 'tag:会议', add: ['待跟进', '跟进/客户'] },
    ]);
  });

  it('drops a rule that would match everything or do nothing', () => {
    /*
     * A rule with no condition is not a wildcard — it is a rule nobody finished
     * — and one with no tags asks for nothing. Keeping either would put a row in
     * the list that the user cannot explain.
     */
    expect(parseWorkspaceSettings('{"tagRules":[{"name":"空","query":"","add":["甲"]}]}').tagRules).toEqual([]);
    expect(parseWorkspaceSettings('{"tagRules":[{"name":"空","query":"tag:甲","add":[]}]}').tagRules).toEqual([]);
    expect(parseWorkspaceSettings('{"tagRules":[{"name":"","query":"tag:甲","add":["甲"]}]}').tagRules).toEqual([]);
    expect(parseWorkspaceSettings('{"tagRules":[{"name":"甲","add":["甲"]}]}').tagRules).toEqual([]);
    expect(parseWorkspaceSettings('{"tagRules":"tag:甲"}').tagRules).toEqual([]);
  });

  it('keeps a switched-off rule switched off, and remembers nothing else', () => {
    const settings = parseWorkspaceSettings(
      '{"tagRules":[{"name":"甲","query":"tag:甲","add":["甲"],"enabled":false,"colour":"red"}]}',
    );

    // Absence is what running means, so only an explicit `false` is kept — and
    // a field nobody reads is not carried around.
    expect(settings.tagRules).toEqual([
      { name: '甲', query: 'tag:甲', add: ['甲'], enabled: false },
    ]);
    expect(
      parseWorkspaceSettings('{"tagRules":[{"name":"甲","query":"tag:甲","add":["甲"]}]}').tagRules,
    ).toEqual([{ name: '甲', query: 'tag:甲', add: ['甲'] }]);
  });

  it('reads the clipboard preference, and keeps it off unless asked for', () => {
    expect(parseWorkspaceSettings('{"clipboardCapture":true}').clipboardCapture).toBe(true);
    // A clipboard holds whatever was copied last; opting in is the default's
    // opposite on purpose (`F-CI-004.5` AC1).
    expect(parseWorkspaceSettings('{}').clipboardCapture).toBe(false);
    expect(parseWorkspaceSettings('{"clipboardCapture":"yes"}').clipboardCapture).toBe(false);
  });

  it('drops a journal direction left in an older workspace file', () => {
    /*
     * `ADR-0272`: the journal reads one way now. A file written by a version
     * that could choose keeps its other settings and loses this one, rather
     * than failing to parse.
     */
    const parsed = parseWorkspaceSettings('{"journalDirection":"top","notesLayout":"grid"}');
    expect(parsed.notesLayout).toBe('grid');
    expect(parsed).not.toHaveProperty('journalDirection');
  });

  it('reads the note layout, and lists notes by name until asked otherwise', () => {
    expect(parseWorkspaceSettings('{"notesLayout":"grid"}').notesLayout).toBe('grid');
    expect(parseWorkspaceSettings('{"notesLayout":"cards"}').notesLayout).toBe('list');
    // A layout nobody implements falls back rather than blanking the page.
    expect(parseWorkspaceSettings('{}').notesLayout).toBe('list');
  });

  it('reads the task layout, and opens as a list until asked otherwise', () => {
    expect(parseWorkspaceSettings('{"tasksLayout":"board"}').tasksLayout).toBe('board');
    expect(parseWorkspaceSettings('{"tasksLayout":"grid"}').tasksLayout).toBe('list');
    expect(parseWorkspaceSettings('{}').tasksLayout).toBe('list');
  });

  it('drops the retired outline-folded setting', () => {
    /*
     * The outline no longer has a durable open/closed state: it rests as a
     * gutter rail and opens as a temporary layer (`ADR-0306`). Workspaces that
     * still contain the old key must open without carrying a meaningless mode.
     */
    expect(parseWorkspaceSettings('{"outlineFolded":true}')).not.toHaveProperty('outlineFolded');
  });

  it('reads the notes that were open, and which one was in front', () => {
    const settings = parseWorkspaceSettings(
      '{"openTabs":["读书"," 写作 ","读书",""],"activeTab":"写作"}',
    );

    // Blanks and repeats are dropped: a tab with no name cannot be drawn, and
    // one note twice would be two tabs onto one file.
    expect(settings.openTabs).toEqual(['读书', '写作']);
    expect(settings.activeTab).toBe('写作');
  });

  it('refuses a front tab that is not open', () => {
    /*
     * A window cannot be in a state its strip cannot draw: the setting names a
     * note that is not among the tabs, so it means "nothing is in front".
     */
    expect(parseWorkspaceSettings('{"openTabs":["读书"],"activeTab":"别的"}').activeTab).toBeNull();
    expect(parseWorkspaceSettings('{}').activeTab).toBeNull();
    expect(parseWorkspaceSettings('{"openTabs":"读书"}').openTabs).toEqual([]);
  });

  it('reads the pinned notes, which do not have to be open', () => {
    const settings = parseWorkspaceSettings('{"pinnedNotes":["读书"," 写作 ","读书"]}');

    /*
     * A favourite is a fact about the workspace rather than about the session:
     * the note is pinned whether or not there is a tab for it, which is what
     * makes the list something a reader can come back to (`US-OE-005.8`).
     */
    expect(settings.pinnedNotes).toEqual(['读书', '写作']);
    expect(settings.openTabs).toEqual([]);
    expect(parseWorkspaceSettings('{}').pinnedNotes).toEqual([]);
    expect(parseWorkspaceSettings('{"pinnedNotes":"读书"}').pinnedNotes).toEqual([]);
  });

  it('reads the notes that were closed, most recent first', () => {
    /*
     * The other half of what a window remembers (`AC-OE-005.5`): what was open,
     * what is pinned, and what was just shut. It is the same slug list read the
     * same way — one reader, so three fields cannot disagree about repeats.
     */
    const settings = parseWorkspaceSettings('{"recentlyClosed":["甲","乙"]}');

    expect(settings.recentlyClosed).toEqual(['甲', '乙']);
    expect(parseWorkspaceSettings('{}').recentlyClosed).toEqual([]);
    expect(parseWorkspaceSettings('{"recentlyClosed":"甲"}').recentlyClosed).toEqual([]);
  });

  it('offers the docked chat unless the workspace says otherwise', () => {
    expect(parseWorkspaceSettings('{"chatPlacement":"off"}').chatPlacement).toBe('off');
    expect(parseWorkspaceSettings('{"chatPlacement":"home"}').chatPlacement).toBe('home');
    expect(parseWorkspaceSettings('{"chatPlacement":"floating"}').chatPlacement).toBe('dock');
    expect(parseWorkspaceSettings('{}').chatPlacement).toBe('dock');
  });

  it('resumes what was open unless the workspace asks for the timeline', () => {
    /*
     * The start address has meant "wherever I was" since the tab strip existed
     * (`AC-OE-005.4`), so a file that says nothing keeps resuming; a word the
     * reader does not understand must not send them somewhere else.
     */
    expect(parseWorkspaceSettings('{"startup":"journal"}').startup).toBe('journal');
    expect(parseWorkspaceSettings('{"startup":"last-note"}').startup).toBe('resume');
    expect(parseWorkspaceSettings('{}').startup).toBe('resume');
  });

  it('treats a malformed preferred agent as "let the bridge decide"', () => {
    expect(parseWorkspaceSettings('{"preferredAgent":42}').preferredAgent).toBeNull();
    expect(parseWorkspaceSettings('{"preferredAgent":""}').preferredAgent).toBeNull();
  });

  it('reads the export layout, field by field', () => {
    expect(parseWorkspaceSettings('{"exportLayout":{"theme":"night"}}').exportLayout).toEqual({
      ...DEFAULT_EXPORT_LAYOUT,
      theme: 'night',
    });

    /*
     * A file written by an older version, or edited by hand, keeps the choices
     * it still understands: one unknown word must not reset the rest.
     */
    expect(
      parseWorkspaceSettings('{"exportLayout":{"page":"A3","margin":"wide"}}').exportLayout,
    ).toEqual({ ...DEFAULT_EXPORT_LAYOUT, margin: 'wide' });

    expect(parseWorkspaceSettings('{"exportLayout":"A4"}').exportLayout).toEqual(
      DEFAULT_EXPORT_LAYOUT,
    );
  });

  it('falls back to defaults for corrupt or unknown input', () => {
    expect(parseWorkspaceSettings('not json')).toEqual(DEFAULT_WORKSPACE_SETTINGS);
    expect(parseWorkspaceSettings('[]')).toEqual(DEFAULT_WORKSPACE_SETTINGS);
    expect(parseWorkspaceSettings('{"journalGranularity":"hourly"}')).toEqual(
      DEFAULT_WORKSPACE_SETTINGS,
    );
  });
});

describe('read/writeWorkspaceSettings', () => {
  it('round-trips through the workspace carrier', async () => {
    const storage = createMemoryStorage();

    await writeWorkspaceSettings(storage, {
      journalGranularity: 'daily',
      preferredAgent: 'codex',
      suggestTagsOnCapture: true,
      quietSuggestions: false,
      clipboardCapture: true,
      appearance: 'dark',
      interfaceTheme: 'mist',
      groupEntriesBy: 'month',
      notesLayout: 'grid',
      tasksLayout: 'board',
      chatPlacement: 'off',
      startup: 'resume',
      exportLayout: {
        theme: 'serif',
        page: 'letter',
        orientation: 'landscape',
        margin: 'wide',
        textSize: 'large',
      },
      captureShortcuts: { blank: 'Alt+C', context: 'Alt+V' },
      contextCapture: false,
      activityCapture: false,
      savedQueries: [{ name: '待整理', query: 'todo:open' }],
      tagRules: [{ name: '会议跟进', query: 'tag:会议', add: ['待跟进'], enabled: false }],
      calendarSources: CALENDAR_SOURCE_KEYS,
      calendarFeedUrl: null,
      transcriber: null,
      currentChatId: null,
      remindDueItems: true,
      deadlineWarningDays: 14,
      insights: DEFAULT_INSIGHT_BUDGET,
      previewMode: DEFAULT_PREVIEW_MODE,
      notesSort: 'recent',
      openTabs: ['reading', 'writing'],
      activeTab: 'writing',
      pinnedNotes: ['writing'],
      recentlyClosed: ['reading'],
      editorMode: 'live',
      alwaysShowFoldGutter: false,
      showEditorGutter: true,
      headingIndent: 'by-level',
      sourceFrameStyle: 'dashed',
      renderValues: false,
      metadataDisplay: 'structured',
      readingWidth: 'comfortable',
      textSize: 'default',
      reviewReminder: null,
    });

    await expect(storage.readText(SETTINGS_FILE)).resolves.toContain('"journalGranularity": "daily"');
    await expect(readWorkspaceSettings(storage)).resolves.toEqual({
      journalGranularity: 'daily',
      preferredAgent: 'codex',
      suggestTagsOnCapture: true,
      quietSuggestions: false,
      clipboardCapture: true,
      appearance: 'dark',
      interfaceTheme: 'mist',
      groupEntriesBy: 'month',
      notesLayout: 'grid',
      tasksLayout: 'board',
      chatPlacement: 'off',
      startup: 'resume',
      exportLayout: {
        theme: 'serif',
        page: 'letter',
        orientation: 'landscape',
        margin: 'wide',
        textSize: 'large',
      },
      captureShortcuts: { blank: 'Alt+C', context: 'Alt+V' },
      contextCapture: false,
      activityCapture: false,
      savedQueries: [{ name: '待整理', query: 'todo:open' }],
      tagRules: [{ name: '会议跟进', query: 'tag:会议', add: ['待跟进'], enabled: false }],
      calendarSources: CALENDAR_SOURCE_KEYS,
      calendarFeedUrl: null,
      transcriber: null,
      currentChatId: null,
      remindDueItems: true,
      deadlineWarningDays: 14,
      insights: DEFAULT_INSIGHT_BUDGET,
      previewMode: DEFAULT_PREVIEW_MODE,
      notesSort: 'recent',
      openTabs: ['reading', 'writing'],
      activeTab: 'writing',
      pinnedNotes: ['writing'],
      recentlyClosed: ['reading'],
      editorMode: 'live',
      alwaysShowFoldGutter: false,
      showEditorGutter: true,
      headingIndent: 'by-level',
      sourceFrameStyle: 'dashed',
      renderValues: false,
      metadataDisplay: 'structured',
      readingWidth: 'comfortable',
      textSize: 'default',
      reviewReminder: null,
    });
  });

  it('keeps the capture chords when something else is saved', async () => {
    const storage = createMemoryStorage({
      [SETTINGS_FILE]: '{"captureShortcuts":{"blank":"Alt+Shift+C","context":"Alt+Shift+V"}}',
    });

    /*
     * The desktop shell registers these, and the application is the only writer
     * of the file: a settings save that dropped them would take the user's
     * chords away without saying so.
     */
    const settings = await readWorkspaceSettings(storage);
    await writeWorkspaceSettings(storage, { ...settings, appearance: 'light' });

    await expect(readWorkspaceSettings(storage)).resolves.toMatchObject({
      appearance: 'light',
      captureShortcuts: { blank: 'Alt+Shift+C', context: 'Alt+Shift+V' },
    });
  });

  it('lets a workspace refuse context capture', async () => {
    // Off is the setting the desktop shell obeys by releasing the chord.
    expect(parseWorkspaceSettings('{"contextCapture":false}').contextCapture).toBe(false);
    expect(parseWorkspaceSettings('{"contextCapture":"no"}').contextCapture).toBe(true);
    expect(parseWorkspaceSettings(null).contextCapture).toBe(true);
    /*
     * Recording what the machine is showing is the opposite default
     * (`ADR-0152`): a capture is an act somebody took, and a record is a habit
     * the application would be starting on their behalf.
     */
    expect(parseWorkspaceSettings('{"activityCapture":true}').activityCapture).toBe(true);
    expect(parseWorkspaceSettings('{"activityCapture":false}').activityCapture).toBe(false);
    expect(parseWorkspaceSettings('{"activityCapture":"yes"}').activityCapture).toBe(false);
    expect(parseWorkspaceSettings(null).activityCapture).toBe(false);
  });

  it('reads the views a workspace keeps', () => {
    const settings = parseWorkspaceSettings(
      '{"savedQueries":[{"name":"待整理","query":"todo:open -tag:archive"}]}',
    );

    expect(settings.savedQueries).toEqual([{ name: '待整理', query: 'todo:open -tag:archive' }]);
    // Nothing saved is the normal case, and it costs no rows in the rail.
    expect(parseWorkspaceSettings(null).savedQueries).toEqual([]);
  });

  it('drops a view it cannot list', () => {
    /*
     * A view whose name is missing cannot be shown, and inventing one would put
     * a row in the rail the user never made. The good ones survive beside it.
     */
    const settings = parseWorkspaceSettings(
      JSON.stringify({
        savedQueries: [
          { name: '', query: 'tag:work' },
          { name: '无查询' },
          { query: 'tag:work' },
          'nonsense',
          { name: ' 待整理 ', query: ' todo:open ' },
        ],
      }),
    );

    expect(settings.savedQueries).toEqual([{ name: '待整理', query: 'todo:open' }]);
  });

  it('reads a view’s order and section size, and drops ones it does not know', () => {
    /*
     * A view remembers how its answers are read (`ADR-0117`). An order nobody
     * recognises is dropped rather than repaired: a view that says "sort by
     * whatever" has not asked for anything, and the default is exactly that.
     */
    const settings = parseWorkspaceSettings(
      JSON.stringify({
        savedQueries: [
          { name: '还没处理', query: 'in:journal', sort: 'oldest', group: 'month' },
          { name: '随便', query: 'in:journal', sort: 'shuffle', group: 'week' },
        ],
      }),
    );

    expect(settings.savedQueries).toEqual([
      { name: '还没处理', query: 'in:journal', sort: 'oldest', group: 'month' },
      { name: '随便', query: 'in:journal' },
    ]);
  });

  it('defaults to weekly when nothing has been saved', async () => {
    await expect(readWorkspaceSettings(createMemoryStorage())).resolves.toEqual(
      DEFAULT_WORKSPACE_SETTINGS,
    );
  });
});
