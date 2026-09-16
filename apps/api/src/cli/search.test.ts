import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureIntoWorkspace } from '../capture/journal-capture.ts';
import { searchWorkspace, type WorkspaceMatch } from '../workspace/read-workspace.ts';
import { parseArgs } from './args.ts';
import { EXIT_FOUND, EXIT_NO_MATCHES, EXIT_USAGE, runSearch } from './search.ts';

/**
 * Runs the command with a scripted environment.
 * @param argv - Arguments after the program name.
 * @param options - Environment and the engine to use.
 * @returns The exit code and what was printed.
 */
const run = async (
  argv: readonly string[],
  options: {
    readonly env?: NodeJS.ProcessEnv;
    readonly search?: (options: {
      readonly workspace: string;
      readonly query: string;
      readonly limit?: number;
    }) => Promise<readonly WorkspaceMatch[]>;
  } = {},
) => {
  const printed: string[] = [];
  const problems: string[] = [];
  const intent = parseArgs(argv);
  assert.equal(intent.kind, 'search');

  const code = await runSearch({
    request: intent.kind === 'search' ? intent.request : (null as never),
    env: options.env ?? {},
    search: options.search ?? searchWorkspace,
    stdout: (line) => printed.push(line),
    stderr: (line) => problems.push(line),
  });

  return { code, printed, problems };
};

/** Builds a workspace with one captured entry and one note. */
const seededWorkspace = async (t: { after: (fn: () => void) => void }): Promise<string> => {
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-cli-search-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));

  await captureIntoWorkspace({
    workspace,
    text: '读到一个关于间隔重复的观点',
    now: '2026-09-07T01:15:00.000Z',
  });
  mkdirSync(join(workspace, 'notes'), { recursive: true });
  writeFileSync(
    join(workspace, 'notes', '间隔重复.org'),
    '#+TITLE: 间隔重复\n\n忘记不是失败\n',
    'utf8',
  );
  return workspace;
};

test('finds what the workspace holds, and says where each match is', async (t) => {
  const workspace = await seededWorkspace(t);

  const result = await run(['search', '间隔重复'], { env: { ORGDOWN_WORKSPACE: workspace } });

  assert.equal(result.code, EXIT_FOUND);
  const output = result.printed.join('\n');
  // A person recognises a record by its day and title, and acts on its id.
  assert.match(output, /2026-09-07 {2}读到一个关于间隔重复的观点/);
  assert.match(output, /journal:/);
  assert.match(output, /间隔重复\n/);
});

test('says nothing matched, and says it through the exit code', async (t) => {
  const workspace = await seededWorkspace(t);

  const result = await run(['search', '没有这回事'], { env: { ORGDOWN_WORKSPACE: workspace } });

  // `1`, the way grep says it: a script wants to know without parsing output.
  assert.equal(result.code, EXIT_NO_MATCHES);
  assert.match(result.printed.join('\n'), /没有匹配/);
});

test('answers a script in JSON, and still reports no matches', async (t) => {
  const workspace = await seededWorkspace(t);

  const found = await run(['search', 'tag:不存在', '--json'], {
    env: { ORGDOWN_WORKSPACE: workspace },
  });
  assert.equal(found.code, EXIT_NO_MATCHES);
  assert.deepEqual(JSON.parse(found.printed.join('\n')), { query: 'tag:不存在', matches: [] });

  const matches = await run(['search', '间隔重复', '--json', '--limit', '1'], {
    env: { ORGDOWN_WORKSPACE: workspace },
  });
  assert.equal(matches.code, EXIT_FOUND);
  const payload = JSON.parse(matches.printed.join('\n')) as {
    readonly query: string;
    readonly matches: readonly WorkspaceMatch[];
  };
  assert.equal(payload.query, '间隔重复');
  assert.equal(payload.matches.length, 1);
  // The reader walks the journal first and the notes after it, so a limit takes
  // from the front of that order.
  assert.equal(payload.matches[0]?.kind, 'journal');
});

test('has no workspace until the user names one', async () => {
  const result = await run(['search', 'x']);

  assert.equal(result.code, EXIT_USAGE);
  assert.match(result.problems.join('\n'), /没有可搜索的工作区/);
});

test('refuses to search for nothing', async () => {
  const result = await run(['search'], { env: { ORGDOWN_WORKSPACE: '/tmp/whatever' } });

  assert.equal(result.code, EXIT_USAGE);
  assert.match(result.problems.join('\n'), /没有要搜的内容/);
});

test('reports a failure with the reason, rather than pretending it is empty', async () => {
  const result = await run(['search', 'x'], {
    env: { ORGDOWN_WORKSPACE: '/tmp/whatever' },
    search: async () => {
      throw new Error('EACCES');
    },
  });

  // "Nothing matched" and "I could not look" are different answers, and a
  // script acting on the first when the second happened would be misled.
  assert.equal(result.code, EXIT_USAGE);
  assert.match(result.problems.join('\n'), /EACCES/);
});
