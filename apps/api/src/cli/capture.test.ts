import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureIntoWorkspace } from '../capture/journal-capture.ts';
import { parseArgs } from './args.ts';
import { EXIT_OK, EXIT_USAGE, EXIT_WRITE_FAILED, runCapture } from './capture.ts';

/**
 * Runs the command with a scripted environment.
 * @param argv - Arguments after the program name.
 * @param options - Environment, standard input and interactivity.
 * @returns The exit code and what was printed.
 */
const run = async (
  argv: readonly string[],
  options: {
    readonly env?: NodeJS.ProcessEnv;
    readonly stdin?: string;
    readonly interactive?: boolean;
    readonly write?: typeof captureIntoWorkspace;
  } = {},
) => {
  const printed: string[] = [];
  const problems: string[] = [];
  const intent = parseArgs(argv);
  assert.equal(intent.kind, 'capture');

  const code = await runCapture({
    request: intent.kind === 'capture' ? intent.request : (null as never),
    env: options.env ?? {},
    stdinIsInteractive: options.interactive ?? false,
    readStdin: async () => options.stdin ?? '',
    write: options.write ?? captureIntoWorkspace,
    stdout: (line) => printed.push(line),
    stderr: (line) => problems.push(line),
  });

  return { code, printed, problems };
};

test('writes a capture and says where it landed', async (t) => {
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-cli-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));

  const result = await run(['capture', '来自终端的一个想法'], { env: { ORGDOWN_WORKSPACE: workspace } });

  assert.equal(result.code, EXIT_OK);
  assert.match(result.printed.join('\n'), /^已记入 journal\/\d{4}\/\d{4}-\d{2}-\d{2}\.org/);
});

test('reads a paragraph from standard input', async (t) => {
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-cli-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));

  // A pipe is not a terminal, so this is the `echo … | orgdown capture` case.
  const result = await run(['capture'], {
    env: { ORGDOWN_WORKSPACE: workspace },
    stdin: '第一行\n第二行',
  });

  assert.equal(result.code, EXIT_OK);
  const file = readFileSync(join(workspace, result.printed[0]!.replace('已记入 ', '')), 'utf8');
  assert.match(file, /第一行/);
  assert.match(file, /第二行/);
});

test('takes the words first and what was piped after them', async (t) => {
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-cli-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));

  // Asking for it explicitly is what lets both arrive: the words give the
  // entry its headline, the pipe gives it the body.
  const result = await run(['capture', '关于这段', '-'], {
    env: { ORGDOWN_WORKSPACE: workspace },
    stdin: '正文',
  });

  const file = readFileSync(join(workspace, result.printed[0]!.replace('已记入 ', '')), 'utf8');
  assert.match(file, /关于这段\n.*正文/s);
});

test('accepts a workspace flag instead of the environment', async (t) => {
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-cli-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));

  const result = await run(['capture', '想法', '--workspace', workspace]);

  assert.equal(result.code, EXIT_OK);
});

test('answers a script in JSON when asked', async (t) => {
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-cli-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));

  const result = await run(['capture', '想法', '--json'], {
    env: { ORGDOWN_WORKSPACE: workspace },
  });

  const parsed = JSON.parse(result.printed[0] ?? '{}') as Record<string, unknown>;
  assert.equal(typeof parsed.id, 'string');
  assert.match(String(parsed.bucket), /^journal\//);
});

test('records the context the shell would have supplied', async (t) => {
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-cli-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));

  const result = await run(
    ['capture', '想法', '--app', 'com.apple.Terminal', '--window', 'Terminal — zsh'],
    { env: { ORGDOWN_WORKSPACE: workspace } },
  );

  const file = readFileSync(join(workspace, result.printed[0]!.replace('已记入 ', '')), 'utf8');
  assert.match(file, /:CAPTURED_APP: com\.apple\.Terminal/);
  assert.match(file, /:CAPTURED_WINDOW: Terminal — zsh/);
});

test('says what is missing instead of writing somewhere unexpected', async () => {
  const result = await run(['capture', '想法'], { env: {} });

  assert.equal(result.code, EXIT_USAGE);
  assert.match(result.problems.join('\n'), /ORGDOWN_WORKSPACE/);
});

test('does not hang waiting for a person to type at it', async () => {
  const result = await run(['capture'], { env: { ORGDOWN_WORKSPACE: '/notes' }, interactive: true });

  assert.equal(result.code, EXIT_USAGE);
  assert.match(result.problems.join('\n'), /没有内容可记/);
});

test('reports a failed write with the reason', async () => {
  const result = await run(['capture', '想法'], {
    env: { ORGDOWN_WORKSPACE: '/notes' },
    write: async () => {
      throw new Error('EACCES: permission denied');
    },
  });

  assert.equal(result.code, EXIT_WRITE_FAILED);
  assert.match(result.problems.join('\n'), /permission denied/);
});
