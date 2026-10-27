import { describe, expect, it } from 'vitest';
import { zipEntries } from '@orgdown/orgdown-export';

/**
 * A Word package with the part the reader needs.
 *
 * Built with the application's own zip writer — the same one the Word export
 * uses — so this test is a round trip in one direction rather than a fixture
 * nobody writes.
 *
 * @param document - The `w:body` contents.
 * @returns The package's bytes.
 */
const docxOf = async (document: string): Promise<Uint8Array> =>
  zipEntries([
    {
      path: 'word/document.xml',
      bytes: new TextEncoder().encode(`<w:document>${document}</w:document>`),
    },
  ]);

import type { ImportCandidate } from './import-notes';
import {
  BUILT_IN_IMPORT_EXTENSIONS,
  describeKept,
  extensionOf,
  isMediaName,
  planImport,
  resolveRelative,
  rewriteMediaLinks,
  stemOf,
  type ImportReaders,
} from './import-notes';

describe('planning an import', async () => {
  it('takes the title from the file when the file has none of its own', async () => {
    const plan = await planImport([{ name: '读书笔记.md', path: '读书笔记.md', text: '一句话。\n' }]);

    // A note called 未命名 is a note nobody finds again.
    expect(plan.candidates[0]?.title).toBe('读书笔记');
    expect(plan.candidates[0]?.body).toBe('一句话。');
  });

  it('prefers the title the file itself wrote', async () => {
    const plan = await planImport([{ name: 'untitled-3.md', path: 'untitled-3.md', text: '# 间隔重复\n\n正文\n' }]);

    expect(plan.candidates[0]?.title).toBe('间隔重复');
  });

  it('does not convert a plain text file', async () => {
    /*
     * A `.txt` file was not written in Markdown: rewriting its `**stars**` would
     * be us inventing markup the author never used.
     */
    const plan = await planImport([{ name: 'notes.txt', path: 'notes.txt', text: 'a **bold** claim\n' }]);

    expect(plan.candidates[0]?.body).toBe('a **bold** claim');
    expect(plan.candidates[0]?.kept).toEqual([]);
  });

  it('reads an exported page as HTML, and says what it could not carry', async () => {
    const plan = await planImport([
      {
        name: '读书.html',
        path: '导出的/读书.html',
        text: '<html><head><style>p{color:red}</style></head><body><h1>间隔重复</h1><p>忘记不是失败。</p></body></html>',
      },
    ]);
    const [candidate] = plan.candidates;

    expect(candidate?.title).toBe('间隔重复');
    expect(candidate?.body).toBe('忘记不是失败。');
    // The stylesheet was not writing, and the preview says so in the user's words.
    expect(describeKept(candidate!)).toBe('1 处脚本或样式没有导入');
  });

  it('copies the picture an exported page points at, like one Markdown pointed at', async () => {
    const plan = await planImport(
      [{ name: 'page.html', path: 'vault/page.html', text: '<p>看图</p><img src="img/a.png" alt="图">' }],
      [{ path: 'vault/img/a.png', name: 'a.png' }],
    );

    expect(plan.candidates[0]?.media).toEqual(['vault/img/a.png']);
    expect(plan.media.map((file) => file.path)).toEqual(['vault/img/a.png']);
    expect(plan.candidates[0]?.body).toContain('[[img/a.png][图]]');
  });

  it('reads an OPML outline as headings, by how deep it sits', async () => {
    const plan = await planImport([
      {
        name: '订阅.opml',
        path: '订阅.opml',
        text: '<opml><body><outline text="读书"><outline text="方法"/></outline></body></opml>',
      },
    ]);

    expect(plan.candidates[0]?.title).toBe('订阅');
    expect(plan.candidates[0]?.body).toBe('* 读书\n** 方法');
  });

  it('does not read a file called `.xml` as an outline', async () => {
    /*
     * `.opml` and nothing else: an `.xml` file may be anything, and reading
     * somebody's configuration as an outline of their notes is a worse answer
     * than importing it as the text it is.
     */
    const plan = await planImport([
      { name: 'config.xml', path: 'config.xml', text: '<outline text="这不是文稿"/>' },
    ]);

    expect(plan.candidates[0]?.body).toBe('<outline text="这不是文稿"/>');
    expect(plan.candidates[0]?.title).toBe('config');
  });

  it('reads a Word package from its bytes, and says what is inside it', async () => {
    /*
     * `F-DP-006` US1 AC7 (`ADR-0091`): a `.docx` has no text until it is
     * unpacked, so the planner is handed the file and the reader opens it.
     */
    const plan = await planImport([
      {
        name: '论文.docx',
        path: '论文.docx',
        text: '',
        bytes: await docxOf(
          '<w:p><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:r><w:t>间隔重复</w:t></w:r></w:p>' +
            '<w:p><w:r><w:t>忘记不是失败。</w:t></w:r><w:r><w:drawing/></w:r></w:p>',
        ),
      },
    ]);
    const [candidate] = plan.candidates;

    expect(candidate?.title).toBe('间隔重复');
    expect(candidate?.body).toContain('忘记不是失败。');
    // A picture inside the package is not a file this import can copy yet, and
    // the plan says so rather than pretending the document had none.
    expect(describeKept(candidate!)).toContain('在文档包里');
  });

  it('does not treat a Word file with no bytes as an empty one', async () => {
    // The empty-file rule is about files with nothing in them, and a package's
    // content is not its (empty) text field.
    const plan = await planImport([{ name: '空的.docx', path: '空的.docx', text: '' }]);

    expect(plan.skipped).toEqual(['空的.docx']);
  });

  it('reports a video it could not carry, and a tag it kept as-is', async () => {
    const plan = await planImport([
      {
        name: '带视频.html',
        path: '带视频.html',
        text: '<p>先说一句</p><video src="a.mp4"></video><form><input name="x"></form>',
      },
    ]);
    const [candidate] = plan.candidates;

    /*
     * A form and the control inside it are two elements this converter has no
     * Org for, so the count is two: the report counts what it read, not what it
     * would have liked to read.
     */
    expect(describeKept(candidate!)).toBe(
      '1 处音视频或画布没有导入 · 2 处 HTML 原样保留',
    );
  });

  it('skips a file with nothing in it, and names it', async () => {
    const plan = await planImport([
      { name: '空的.md', path: '空的.md', text: '   \n' },
      { name: '有内容的.md', path: '有内容的.md', text: '正文\n' },
    ]);

    expect(plan.candidates).toHaveLength(1);
    expect(plan.skipped).toEqual(['空的.md']);
  });

  it('carries what the conversion could not read, so the preview can say it', async () => {
    const plan = await planImport([
      { name: '混着.html.md', path: '混着.html.md', text: '<div>\n一段话\n</div>\n\n![图](./a.png)\n' },
    ]);
    const [candidate] = plan.candidates;

    expect(candidate).toBeDefined();
    expect(describeKept(candidate!)).toBe('2 处 HTML 原样保留 · 1 张图片只留了链接（文件没有复制）');
  });

  it('says nothing about a file it understood completely', async () => {
    const plan = await planImport([{ name: 'plain.md', path: 'plain.md', text: '# 标题\n\n正文\n' }]);

    expect(describeKept(plan.candidates[0]!)).toBe('');
  });

  it('reads a stem out of a name, extension and all', async () => {
    expect(stemOf('读书笔记.md')).toBe('读书笔记');
    expect(stemOf('a.b.markdown')).toBe('a.b');
    expect(stemOf('no-extension')).toBe('no-extension');
  });
});

describe('a folder, with its pictures', async () => {
  it('resolves a link against the note’s own folder', async () => {
    expect(resolveRelative('notes/day', 'img/a.png')).toBe('notes/day/img/a.png');
    expect(resolveRelative('notes/day', '../shared/a.png')).toBe('notes/shared/a.png');
    // Nothing outside what the user chose: importing it is not our business.
    expect(resolveRelative('', '../a.png')).toBeNull();
    expect(resolveRelative('notes', '../../a.png')).toBeNull();
  });

  it('copies only the media a note points at', async () => {
    const plan = await planImport(
      [{ name: 'one.md', path: 'notes/one.md', text: '# One\n\n![图](img/a.png)\n' }],
      [
        { path: 'notes/img/a.png', name: 'a.png' },
        { path: 'notes/img/unused.png', name: 'unused.png' },
      ],
    );

    expect(plan.candidates[0]?.media).toEqual(['notes/img/a.png']);
    expect(plan.media.map((file) => file.path)).toEqual(['notes/img/a.png']);
    // An asset folder nobody references is not a backup.
    expect(plan.unused).toEqual(['notes/img/unused.png']);
  });

  it('rewrites the links of what was copied, and leaves the rest alone', async () => {
    const body = '[[./img/a.png][图]] 和 [[https://example.com][外链]]';
    const copied = new Map([['notes/img/a.png', 'journal/attachments/abc.png']]);

    expect(rewriteMediaLinks(body, 'notes/one.md', copied)).toBe(
      '[[file:journal/attachments/abc.png][图]] 和 [[https://example.com][外链]]',
    );
    // A picture the import did not copy keeps the link it had: pointing it at
    // nothing would be worse than pointing it at the folder it came from.
    expect(rewriteMediaLinks(body, 'notes/one.md', new Map())).toBe(body);
  });

  it('knows what is media and what is a document', async () => {
    expect(isMediaName('a.png')).toBe(true);
    expect(isMediaName('a.MP4')).toBe(true);
    expect(isMediaName('a.pdf')).toBe(true);
    expect(isMediaName('a.md')).toBe(false);
    expect(isMediaName('a.txt')).toBe(false);
  });

  it('plans a whole notebook from one Evernote export', async () => {
    /*
     * The one format where a file is not a note (`ADR-0105`): a `.enex` holds a
     * notebook, and the plan lists notes rather than files.
     */
    const enex = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<en-export>',
      '<note><title>甲</title><content><![CDATA[<en-note><div>第一段。</div></en-note>]]></content></note>',
      '<note><title>乙</title><content><![CDATA[<en-note><h1>小标题</h1><div>第二段。</div></en-note>]]></content>',
      '<resource><data encoding="base64">iVBORw0KGgo=</data><mime>image/png</mime>',
      '<resource-attributes><file-name>图.png</file-name></resource-attributes></resource></note>',
      '</en-export>',
    ].join('\n');

    const plan = await planImport([{ name: '我的文稿本.enex', path: '我的文稿本.enex', text: enex }]);

    expect(plan.candidates.map((candidate) => candidate.title)).toEqual(['甲', '乙']);
    /*
     * The picture comes out of the export and travels with the plan (`ADR-0106`):
     * the note links it, and the import writes it beside the note.
     */
    expect(plan.candidates[1]?.media).toEqual(['attachments/图.png']);
    expect(plan.media.map((file) => file.path)).toEqual(['attachments/图.png']);
    expect(plan.media[0]?.bytes?.slice(0, 4)).toEqual(Uint8Array.from([0x89, 0x50, 0x4e, 0x47]));
    expect(plan.candidates[1]?.body).toContain('[[attachments/图.png][图.png]]');
  });

  it('plans a Notion export, pages and their files, from one zip', async () => {
    /*
     * A Notion export is a zip (`ADR-0107`): pages at the root, their files in a
     * folder beside them, databases as CSV. The reader produces notes *and* the
     * files they point at (`ADR-0106`), so the plan looks like a folder import
     * with fewer steps.
     */
    const archive = await zipEntries([
      {
        path: '间隔重复 1f2e3d4c5b6a79887766554433221100.md',
        bytes: new TextEncoder().encode(
          '# 间隔重复\n\n![白板](间隔重复%201f2e3d4c5b6a79887766554433221100/白板.png)\n',
        ),
      },
      {
        path: '间隔重复 1f2e3d4c5b6a79887766554433221100/白板.png',
        bytes: Uint8Array.from([0x89, 0x50, 0x4e, 0x47]),
      },
      { path: '任务库 00112233445566778899aabbccddeeff.csv', bytes: new TextEncoder().encode('a,b\n') },
    ]);

    const plan = await planImport([
      { name: '我的 Notion 导出.zip', path: '我的 Notion 导出.zip', text: '', bytes: archive },
    ]);

    expect(plan.candidates.map((candidate) => candidate.title)).toEqual(['间隔重复']);
    // The link is percent-encoded, the file is not, and the resolver reads both.
    expect(plan.candidates[0]?.media).toEqual([
      '间隔重复 1f2e3d4c5b6a79887766554433221100/白板.png',
    ]);
    expect(plan.media).toHaveLength(1);
    expect(describeKept(plan.candidates[0] as ImportCandidate)).toContain('数据库');
  });
});

describe('a format a plugin reads', () => {
  /** Readers that answer whatever this test says, and count the calls. */
  const readersOf = (
    answer: Awaited<ReturnType<ImportReaders['read']>>,
    extensions: readonly string[] = ['.csv'],
  ): { readonly readers: ImportReaders; readonly calls: string[] } => {
    const calls: string[] = [];
    return {
      calls,
      readers: {
        extensions,
        read: async (source) => {
          calls.push(source.name);
          return answer;
        },
      },
    };
  };

  it("turns a plugin's document into a candidate, report and all", async () => {
    /*
     * `ADR-0163` §5: what comes back is the note and what could not be read, and
     * it goes into the **existing plan** — a plugin's conversion is shown before
     * it is written, exactly like a built-in one (`ADR-0075`).
     */
    const { readers, calls } = readersOf({
      kind: 'document',
      note: {
        title: '',
        body: '* 一篇论文\n  - 作者：Ada Lovelace\n',
        kept: [{ line: 0, reason: 'html', text: '<p>…</p>' }],
      },
    });

    const plan = await planImport(
      [{ name: '我的文库.csv', path: '我的文库.csv', text: '', bytes: new Uint8Array([1]) }],
      [],
      readers,
    );

    expect(calls).toEqual(['我的文库.csv']);
    // A plugin's document names its own title or falls back to the file's stem,
    // exactly like every other reader.
    expect(plan.candidates[0]?.title).toBe('我的文库');
    expect(plan.candidates[0]?.body).toContain('Ada Lovelace');
    // The plugin's loss is counted by the application's own sentence.
    expect(describeKept(plan.candidates[0] as ImportCandidate)).toContain('HTML');
    expect(plan.failed).toEqual([]);
  });

  it('says so when a plugin could not read the file, rather than importing rubble', async () => {
    const { readers } = readersOf({
      kind: 'failed',
      message: '这看起来不是 Zotero 导出的 CSV：没有 Title 这一列。',
    });

    const plan = await planImport(
      [{ name: '账本.csv', path: '账本.csv', text: '', bytes: new Uint8Array([1]) }],
      [],
      readers,
    );

    expect(plan.candidates).toEqual([]);
    expect(plan.failed).toEqual([
      { source: '账本.csv', message: '这看起来不是 Zotero 导出的 CSV：没有 Title 这一列。' },
    ]);
  });

  it('never asks a plugin for a format the application reads itself', async () => {
    /*
     * The second rule of `ADR-0163` §3, at the layer where it is decided: a
     * plugin that claimed Markdown is simply not consulted, and the built-in
     * reader answers — enabling a plugin cannot take an offline reader away.
     */
    const { readers, calls } = readersOf(
      { kind: 'document', note: { title: '', body: '插件读的', kept: [] } },
      ['.md'],
    );

    const plan = await planImport(
      [{ name: '文稿.md', path: '文稿.md', text: '# 标题\n' }],
      [],
      readers,
    );

    expect(calls).toEqual([]);
    expect(plan.candidates[0]?.title).toBe('标题');
  });

  it('leaves a format nobody claims as the text it is', async () => {
    const { readers, calls } = readersOf({ kind: 'none' }, ['.csv']);

    const plan = await planImport(
      [{ name: '文稿.unknown', path: '文稿.unknown', text: '原样' }],
      [],
      readers,
    );

    expect(calls).toEqual([]);
    expect(plan.candidates[0]?.body).toBe('原样');
  });

  it('knows every format the application reads, and only those', () => {
    /*
     * The list is the first half of `ADR-0125` §4's split, and it is what a
     * plugin is never offered. Pinned here so adding a reader to the application
     * is a change somebody has to think about, rather than a silent extra option
     * a plugin already claimed.
     */
    expect([...BUILT_IN_IMPORT_EXTENSIONS].sort()).toEqual(
      ['.docx', '.enex', '.htm', '.html', '.markdown', '.md', '.mdown', '.mkd', '.opml', '.txt', '.zip'].sort(),
    );
    expect(extensionOf('My Notes.CSV')).toBe('.csv');
    expect(extensionOf('no-extension')).toBe('');
  });
});
