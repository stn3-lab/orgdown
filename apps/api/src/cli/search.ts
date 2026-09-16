/**
 * The search command, without the process around it.
 *
 * Same shape as {@link runCapture}: the workspace, the engine, and the two
 * output streams arrive as arguments, so the part a script depends on — exit
 * codes, what is printed, what `--json` carries — is testable without spawning
 * anything.
 */

import type { WorkspaceMatch } from '../workspace/read-workspace.ts';
import type { SearchRequest } from './args.ts';

/** Exit codes the command promises to scripts. */
export const EXIT_FOUND = 0;
/**
 * Nothing matched.
 *
 * `1`, the way `grep` says it: a script that asks a question wants to know when
 * the answer is "nothing" without parsing the output.
 */
export const EXIT_NO_MATCHES = 1;
/** The invocation or the configuration was unusable. */
export const EXIT_USAGE = 2;

/** What {@link runSearch} needs from its surroundings. */
export interface SearchRunOptions {
  readonly request: SearchRequest;
  /** Environment the workspace may be named in. */
  readonly env: NodeJS.ProcessEnv;
  /** Answers the query; the real one reads the workspace on disk. */
  readonly search: (options: {
    readonly workspace: string;
    readonly query: string;
    readonly limit?: number;
  }) => Promise<readonly WorkspaceMatch[]>;
  readonly stdout: (line: string) => void;
  readonly stderr: (line: string) => void;
}

/**
 * Renders one match for a person.
 *
 * The day and the title first, because that is how the user recognises a
 * record; the line that matched underneath, because that is why it is here.
 * The id goes last and in full, because it is what a script — or the next
 * command — can act on.
 *
 * @param match - A match.
 * @returns Two lines, or one when the snippet repeats the title.
 */
const humanLines = (match: WorkspaceMatch): readonly string[] => {
  const head = match.day === '' ? match.title : `${match.day}  ${match.title}`;
  const snippet = match.snippet.trim();
  const detail = snippet === '' || snippet === match.title ? [] : [`    ${snippet}`];
  return [head, ...detail, `    ${match.id}`];
};

/**
 * Runs the search command.
 * @param options - Request, surroundings and the engine.
 * @returns The exit code.
 */
export const runSearch = async (options: SearchRunOptions): Promise<number> => {
  const { request, env, stdout, stderr } = options;
  const workspace = request.workspace ?? env.ORGDOWN_WORKSPACE?.trim() ?? null;

  if (workspace === null || workspace === '') {
    stderr('没有可搜索的工作区：用 --workspace <目录> 指定，或设置 ORGDOWN_WORKSPACE。');
    return EXIT_USAGE;
  }
  if (request.query.trim() === '') {
    stderr('没有要搜的内容：把查询写在命令后面，例如 orgdown search "tag:work"。');
    return EXIT_USAGE;
  }

  let matches: readonly WorkspaceMatch[];
  try {
    matches = await options.search({
      workspace,
      query: request.query,
      ...(request.limit === null ? {} : { limit: request.limit }),
    });
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : '未知原因';
    stderr(`搜索失败：${detail}`);
    return EXIT_USAGE;
  }

  if (request.asJson) {
    stdout(JSON.stringify({ query: request.query, matches }));
  } else if (matches.length === 0) {
    stdout('没有匹配的记录。');
  } else {
    for (const match of matches) {
      for (const line of humanLines(match)) {
        stdout(line);
      }
    }
  }

  // `--json` still answers with `1` when nothing matched: a script should not
  // have to parse the payload to learn that.
  return matches.length === 0 ? EXIT_NO_MATCHES : EXIT_FOUND;
};
