import { describe, expect, it } from 'vitest';
import type { PluginBridge, PluginInfo } from '@/shared/api/plugin-bridge';
import { createPluginReaders, offeredImporters } from './plugin-importers';

/** One installed plugin, as the bridge describes it. */
const plugin = (overrides: Partial<PluginInfo> = {}): PluginInfo => ({
  id: 'zotero-csv',
  name: 'Zotero 导出（CSV）',
  version: '1.0.0',
  description: '',
  permissions: [],
  enabled: true,
  triggers: [],
  config: {},
  configFile: '.orgdown/plugins/zotero-csv/config.json',
  schedule: null,
  lastRun: null,
  engines: null,
  compatible: true,
  imports: [{ extension: 'csv', name: 'Zotero 导出（CSV）' }],
  ...overrides,
});

/** A bridge that answers what the test says. */
const fakeBridge = (
  answer: Awaited<ReturnType<PluginBridge['importFile']>>,
): { readonly bridge: PluginBridge; readonly asked: { id: string; name: string; bytes: number }[] } => {
  const asked: { id: string; name: string; bytes: number }[] = [];
  const bridge: PluginBridge = {
    list: async () => ({ value: { plugins: [], unreadable: [] } }),
    setEnabled: async () => ({ value: { plugins: [], unreadable: [] } }),
    setConfig: async () => ({ value: { plugins: [], unreadable: [] } }),
    uninstall: async () => ({ value: { plugins: [], unreadable: [], folder: '' } }),
    run: async () => ({ value: { text: '', writes: [], captures: [], creates: [] } }),
    importFile: async (id, name, bytes) => {
      asked.push({ id, name, bytes: bytes.length });
      return answer;
    },
    triggerCapture: async () => ({ value: [] }),
    checkSchedule: async () => ({ value: [] }),
  };
  return { bridge, asked };
};

/** A file the user chose, as the dialog hands it over. */
const source = (name: string, bytes = new Uint8Array([1, 2, 3])) => ({
  name,
  path: name,
  text: '',
  bytes,
});

describe('what plugins are offering to read', () => {
  it('offers the formats of the plugins the user turned on', () => {
    const offered = offeredImporters([
      plugin(),
      plugin({
        id: 'otl',
        name: 'VimOutliner',
        imports: [{ extension: 'otl', name: 'VimOutliner 大纲' }],
      }),
    ]);

    expect(offered).toEqual([
      { pluginId: 'zotero-csv', pluginName: 'Zotero 导出（CSV）', extension: '.csv', name: 'Zotero 导出（CSV）' },
      { pluginId: 'otl', pluginName: 'VimOutliner', extension: '.otl', name: 'VimOutliner 大纲' },
    ]);
  });

  it('never offers a format the application reads itself', () => {
    /*
     * `ADR-0163` §3: built-ins win, whoever declares what. Enabling a plugin must
     * not be able to take the offline reader away from a user, and a format with
     * two readers is a coin toss nobody wants to explain.
     */
    const offered = offeredImporters([
      plugin({ imports: [{ extension: 'md', name: '更好的 Markdown' }] }),
      plugin({ id: 'two', imports: [{ extension: 'docx', name: '更好的 Word' }] }),
      plugin({ id: 'three', imports: [{ extension: 'txt', name: '纯文本' }] }),
    ]);

    expect(offered).toEqual([]);
  });

  it('leaves out what the user turned off, or what this version cannot run', () => {
    const offered = offeredImporters([
      plugin({ enabled: false }),
      plugin({ id: 'old', imports: [{ extension: 'otl', name: '大纲' }], compatible: false }),
      plugin({ id: 'java', name: 'Java', imports: [{ extension: 'java', name: '源码' }] }),
    ]);

    expect(offered.map((one) => one.pluginId)).toEqual(['java']);
  });

  it('gives a format declared twice to the first plugin that declared it', () => {
    const offered = offeredImporters([
      plugin({ id: 'first', name: '第一个' }),
      plugin({ id: 'second', name: '第二个' }),
    ]);

    expect(offered).toHaveLength(1);
    expect(offered[0]?.pluginId).toBe('first');
  });
});

describe('reading a file through a plugin', () => {
  it('hands the plugin the file and turns its answer into a note', async () => {
    const { bridge, asked } = fakeBridge({
      value: {
        text: '* 一篇论文\n',
        writes: [],
        captures: [],
        creates: [],
        kept: [{ reason: 'html', text: '<p>…</p>' }],
      },
    });

    const readers = createPluginReaders([plugin()], bridge);
    const outcome = await readers.read(source('我的文库.csv'));

    expect(readers.extensions).toEqual(['.csv']);
    expect(asked).toEqual([{ id: 'zotero-csv', name: '我的文库.csv', bytes: 3 }]);
    expect(outcome).toEqual({
      kind: 'document',
      note: {
        title: '',
        body: '* 一篇论文',
        kept: [{ line: 0, reason: 'html', text: '<p>…</p>' }],
        assets: [],
      },
    });
  });

  it("takes the document's own title, so the note is named by what the plugin knew", async () => {
    /*
     * A plugin answers with a document, and a document names itself with
     * `#+TITLE:`. Leaving that line in the body would write a second title and
     * name the note after the file — the one thing the plugin knew and the
     * application did not.
     */
    const { bridge } = fakeBridge({
      value: {
        text: '#+TITLE: 我的资料库\n\n* 一篇论文\n',
        writes: [],
        captures: [],
        creates: [],
      },
    });

    const outcome = await createPluginReaders([plugin()], bridge).read(
      source('export-2026.csv'),
    );

    expect(outcome).toEqual({
      kind: 'document',
      note: {
        title: '我的资料库',
        body: '* 一篇论文',
        kept: [],
        assets: [],
      },
    });
  });

  it('passes on what the plugin said when it could not read the file', async () => {
    /*
     * A failure is a sentence, not a fallback: the planner records it and the
     * dialog shows it (`ADR-0163` §5). Quietly importing the file as plain text
     * would be the one thing a converter must not do.
     */
    const { bridge } = fakeBridge({ error: '这看起来不是 Zotero 导出的 CSV：没有 Title 这一列。' });

    const outcome = await createPluginReaders([plugin()], bridge).read(source('账本.csv'));

    expect(outcome).toEqual({
      kind: 'failed',
      message: '这看起来不是 Zotero 导出的 CSV：没有 Title 这一列。',
    });
  });

  it('does not ask anybody about a format nobody claimed', async () => {
    const { bridge, asked } = fakeBridge({ value: { text: '', writes: [], captures: [], creates: [] } });
    const readers = createPluginReaders([plugin()], bridge);

    expect(await readers.read(source('照片.otl'))).toEqual({ kind: 'none' });
    // And a file handed over without its bytes is not something to ask about
    // either: a plugin is given the file, not a guess at its text.
    expect(await readers.read({ name: '我的文库.csv', path: '我的文库.csv', text: 'x' })).toEqual({
      kind: 'none',
    });
    expect(asked).toEqual([]);
  });

  it('counts only the kinds of loss this application can name', async () => {
    /*
     * The bridge refuses a reason outside the vocabulary, so this only happens
     * when something that is not this bridge answers. Counting it under a word
     * nobody defined would be inventing the word — so it is dropped, and the
     * report that *can* be read is kept.
     */
    const { bridge } = fakeBridge({
      value: {
        text: 'x',
        writes: [],
        captures: [],
        creates: [],
        kept: [
          { reason: 'vibes', text: '?' },
          { reason: 'image', text: '![a](a.png)' },
        ],
      },
    });

    const outcome = await createPluginReaders([plugin()], bridge).read(source('我的文库.csv'));

    expect(outcome.kind).toBe('document');
    expect(outcome.kind === 'document' ? outcome.note.kept : []).toEqual([
      { line: 0, reason: 'image', text: '![a](a.png)' },
    ]);
  });
});
