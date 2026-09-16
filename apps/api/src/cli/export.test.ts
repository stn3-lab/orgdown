import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureIntoWorkspace } from '../capture/journal-capture.ts';
import { exportWorkspace, type ExportSource } from '../workspace/read-workspace.ts';
import { parseArgs } from './args.ts';
import { EXIT_EMPTY, EXIT_USAGE, EXIT_WROTE, runExport } from './export.ts';

/**
 * Runs the command with a scripted environment.
 * @param argv - Arguments after the program name.
 * @param options - Environment, reader and file writer.
 * @returns The exit code, what was printed, and anything written to a file.
 */
const run = async (
  argv: readonly string[],
  options: {
    readonly env?: NodeJS.ProcessEnv;
    readonly collect?: (options: {
      readonly workspace: string;
      readonly target: string;
      readonly limit?: number;
    }) => Promise<ExportSource | null>;
  } = {},
) => {
  const printed: string[] = [];
  const problems: string[] = [];
  const files: { readonly path: string; readonly text: string }[] = [];
  const documents: string[] = [];
  const intent = parseArgs(argv);
  assert.equal(intent.kind, 'export');

  const code = await runExport({
    request: intent.kind === 'export' ? intent.request : (null as never),
    env: options.env ?? {},
    collect: options.collect ?? exportWorkspace,
    writeFile: async (path, text) => {
      files.push({ path, text });
    },
    writeDocument: (text) => documents.push(text),
    stdout: (line) => printed.push(line),
    stderr: (line) => problems.push(line),
  });

  return { code, printed, problems, files, documents };
};

/** Captures one entry and writes one note into a fresh workspace. */
const seededWorkspace = async (t: { after: (fn: () => void) => void }): Promise<string> => {
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-cli-export-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));

  await captureIntoWorkspace({
    workspace,
    text: '读到一个关于间隔重复的观点 #读书',
    now: '2026-09-07T01:15:00.000Z',
  });
  mkdirSync(join(workspace, 'notes'), { recursive: true });
  writeFileSync(
    join(workspace, 'notes', 'interval.org'),
    '#+TITLE: 间隔重复\n\n* 为什么有效\n  忘记不是失败\n',
    'utf8',
  );
  return workspace;
};

test('exports what a query matched, as one Markdown document', async (t) => {
  const workspace = await seededWorkspace(t);

  const result = await run(['export', 'tag:读书'], { env: { ORGDOWN_WORKSPACE: workspace } });

  assert.equal(result.code, EXIT_WROTE);
  assert.equal(result.documents.length, 1);
  const document = result.documents.join('');
  assert.match(document, /^# 搜索：tag:读书/);
  assert.match(document, /## 2026年9月7日 周一/);
  assert.match(document, /- 读到一个关于间隔重复的观点 #读书/);
  // Printed whole, so a pipe carries the document and nothing else.
  assert.equal(result.problems.length, 0);
});

test('exports one note as a document of its own', async (t) => {
  const workspace = await seededWorkspace(t);

  const result = await run(['export', 'note:interval'], {
    env: { ORGDOWN_WORKSPACE: workspace },
  });

  assert.equal(result.code, EXIT_WROTE);
  const document = result.documents.join('');
  // The note *is* the document: its title appears once, as the title.
  assert.match(document, /^# 间隔重复/);
  assert.equal(document.match(/间隔重复/g)?.length, 1);
  // Its own headings move down under that title.
  assert.match(document, /## 为什么有效/);
});

test('writes a file when asked to, and says where', async (t) => {
  const workspace = await seededWorkspace(t);

  const result = await run(['export', 'note:interval', '--out', 'out.md'], {
    env: { ORGDOWN_WORKSPACE: workspace },
  });

  assert.equal(result.code, EXIT_WROTE);
  assert.equal(result.files.length, 1);
  assert.equal(result.files[0]?.path, 'out.md');
  assert.match(result.files[0]?.text ?? '', /^# 间隔重复/);
  // Nothing goes to standard output when the document went to a file.
  assert.deepEqual(result.printed, ['已导出到 out.md']);
});

test('exports HTML when asked for it', async (t) => {
  const workspace = await seededWorkspace(t);

  const result = await run(['export', 'note:interval', '--to', 'html'], {
    env: { ORGDOWN_WORKSPACE: workspace },
  });

  const document = result.documents.join('');
  assert.match(document, /<title>间隔重复<\/title>/);
  assert.match(document, /<h1>间隔重复<\/h1>/);
});

test('says there was nothing to export, through the exit code', async (t) => {
  const workspace = await seededWorkspace(t);

  const result = await run(['export', 'tag:不存在'], {
    env: { ORGDOWN_WORKSPACE: workspace },
  });

  assert.equal(result.code, EXIT_EMPTY);
  assert.match(result.problems.join('\n'), /没有可导出的内容/);
  assert.deepEqual(result.documents, []);
});

test('has no workspace until the user names one', async () => {
  const result = await run(['export', 'note:interval']);

  assert.equal(result.code, EXIT_USAGE);
  assert.match(result.problems.join('\n'), /没有可导出的工作区/);
});

test('refuses to export nothing', async () => {
  const result = await run(['export'], { env: { ORGDOWN_WORKSPACE: '/tmp/whatever' } });

  assert.equal(result.code, EXIT_USAGE);
  assert.match(result.problems.join('\n'), /没有要导出的内容/);
});

test('reports a failed read with the reason, not as an empty workspace', async () => {
  const result = await run(['export', 'note:interval'], {
    env: { ORGDOWN_WORKSPACE: '/tmp/whatever' },
    collect: async () => {
      throw new Error('EACCES');
    },
  });

  assert.equal(result.code, EXIT_USAGE);
  assert.match(result.problems.join('\n'), /EACCES/);
});
