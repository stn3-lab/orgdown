import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, USAGE } from './args.ts';

test('asks for the usage text when there is no command', () => {
  assert.deepEqual(parseArgs([]), { kind: 'help' });
  assert.deepEqual(parseArgs(['--help']), { kind: 'help' });
  // The text names the command, so a user who reads it knows what to type.
  assert.match(USAGE, /orgdown capture/);
});

test('reads the text to capture from the words after the command', () => {
  const intent = parseArgs(['capture', '间隔重复', '比', '死记硬背', '省时间']);

  assert.equal(intent.kind, 'capture');
  assert.equal(
    intent.kind === 'capture' ? intent.request.text : null,
    '间隔重复 比 死记硬背 省时间',
  );
});

test('carries the context flags through', () => {
  const intent = parseArgs([
    'capture',
    '想法',
    '--from',
    'orgdown://journal/8a1b',
    '--url',
    'https://example.test/a',
    '--app',
    'com.apple.Safari',
    '--window',
    '一篇论文',
  ]);

  assert.deepEqual(intent.kind === 'capture' ? intent.request.context : null, {
    sourceUrl: 'https://example.test/a',
    capturedFrom: 'orgdown://journal/8a1b',
    capturedApp: 'com.apple.Safari',
    capturedWindow: '一篇论文',
  });
});

test('understands the ways a script asks for standard input', () => {
  for (const argv of [['capture', '--stdin'], ['capture', '-']]) {
    const intent = parseArgs(argv);
    assert.equal(intent.kind === 'capture' ? intent.request.readStdin : null, true);
  }
});

test('takes a workspace and asks for machine-readable output', () => {
  const intent = parseArgs(['capture', '想法', '--workspace', '/notes', '--json']);

  assert.equal(intent.kind === 'capture' ? intent.request.workspace : null, '/notes');
  assert.equal(intent.kind === 'capture' ? intent.request.asJson : null, true);
});

test('refuses an unknown command, an unknown flag, and a flag with no value', () => {
  for (const argv of [['publish', 'x'], ['capture', '--nope'], ['capture', '--app']]) {
    const intent = parseArgs(argv);
    assert.equal(intent.kind, 'error', `expected ${argv.join(' ')} to be refused`);
  }
});

test('parses a search: the query, the workspace and the limit', () => {
  const intent = parseArgs([
    'search',
    'tag:work',
    'todo:open',
    '--limit',
    '5',
    '--workspace',
    '/notes',
    '--json',
  ]);

  if (intent.kind !== 'search') {
    throw new Error(`Expected a search, got ${intent.kind}.`);
  }
  // Filters carry punctuation and spaces, so the words are joined back into one
  // query rather than treated as separate ones.
  assert.equal(intent.request.query, 'tag:work todo:open');
  assert.equal(intent.request.limit, 5);
  assert.equal(intent.request.workspace, '/notes');
  assert.equal(intent.request.asJson, true);
});

test('parses an export: the target, the format and the file', () => {
  const intent = parseArgs(['export', 'note:interval', '--to', 'html', '--out', 'x.html']);

  if (intent.kind !== 'export') {
    throw new Error(`Expected an export, got ${intent.kind}.`);
  }
  assert.equal(intent.request.target, 'note:interval');
  assert.equal(intent.request.format, 'html');
  assert.equal(intent.request.out, 'x.html');
  // Markdown is the default: it is the format that can be edited afterwards.
  const byDefault = parseArgs(['export', 'tag:work']);
  assert.equal(byDefault.kind === 'export' ? byDefault.request.format : '', 'md');
  assert.equal(byDefault.kind === 'export' ? byDefault.request.out : 'x', null);
});

test('refuses an export format it cannot render', () => {
  assert.equal(parseArgs(['export', 'note:x', '--to', 'pdf']).kind, 'error');
});

test('refuses a limit that is not a positive whole number', () => {
  for (const value of ['0', '-3', 'five']) {
    assert.equal(parseArgs(['search', 'x', '--limit', value]).kind, 'error');
  }
});

test('reports no text rather than inventing one', () => {
  const intent = parseArgs(['capture', '--json']);

  assert.equal(intent.kind === 'capture' ? intent.request.text : 'x', null);
});
