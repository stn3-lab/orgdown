/**
 * The export command, without the process around it.
 *
 * The third of the same shape (`F-DP-007`): the workspace, the reader and the
 * two output streams arrive as arguments. Rendering is the one thing done here
 * rather than injected, because it is a pure function of the bundle and calling
 * it directly is the honest way to show that the command line and the
 * application produce the same document from the same renderer.
 */

import {
  documentToHtml,
  documentToMarkdown,
  exportToHtml,
  exportToMarkdown,
  isEmptyBundle,
} from '@orgdown/orgdown-export';
import type { ExportSource } from '../workspace/read-workspace.ts';
import type { ExportRequest } from './args.ts';

/** Exit codes the command promises to scripts. */
export const EXIT_WROTE = 0;
/** There was nothing to export. */
export const EXIT_EMPTY = 1;
/** The invocation or the configuration was unusable. */
export const EXIT_USAGE = 2;

/** What {@link runExport} needs from its surroundings. */
export interface ExportRunOptions {
  readonly request: ExportRequest;
  /** Environment the workspace may be named in. */
  readonly env: NodeJS.ProcessEnv;
  /** Collects what to export; the real one reads the workspace on disk. */
  readonly collect: (options: {
    readonly workspace: string;
    readonly target: string;
    readonly limit?: number;
  }) => Promise<ExportSource | null>;
  /** Writes a file, for `--out`. */
  readonly writeFile: (path: string, text: string) => Promise<void>;
  /**
   * Writes the document to standard output, when there is no `--out`.
   *
   * Injected rather than written to `process.stdout` directly: the document is
   * the one thing a caller pipes somewhere, and behaviour that cannot be read
   * in a test is behaviour nobody checks.
   */
  readonly writeDocument: (text: string) => void;
  readonly stdout: (line: string) => void;
  readonly stderr: (line: string) => void;
}


/**
 * Runs the export command.
 * @param options - Request, surroundings, reader and writer.
 * @returns The exit code.
 */
export const runExport = async (options: ExportRunOptions): Promise<number> => {
  const { request, env, stdout, stderr } = options;
  const workspace = request.workspace ?? env.ORGDOWN_WORKSPACE?.trim() ?? null;

  if (workspace === null || workspace === '') {
    stderr('没有可导出的工作区：用 --workspace <目录> 指定，或设置 ORGDOWN_WORKSPACE。');
    return EXIT_USAGE;
  }
  if (request.target.trim() === '') {
    stderr('没有要导出的内容：写一个查询，或 note:<slug> 指明一篇笔记。');
    return EXIT_USAGE;
  }
  if (request.out !== null && request.out.trim() === '') {
    stderr('--out 需要一个文件路径。');
    return EXIT_USAGE;
  }

  let source: ExportSource | null;
  try {
    source = await options.collect({
      workspace,
      target: request.target,
      ...(request.limit === null ? {} : { limit: request.limit }),
    });
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : '未知原因';
    stderr(`导出失败：${detail}`);
    return EXIT_USAGE;
  }

  if (source === null || (source.kind === 'bundle' && isEmptyBundle(source.bundle))) {
    stderr('没有可导出的内容：这个查询没有匹配，或这篇笔记不存在。');
    return EXIT_EMPTY;
  }

  /*
   * A note is the document; a set of matches is a document *about* them, named
   * after the query the way the application names a search export.
   */
  const document =
    source.kind === 'document'
      ? request.format === 'html'
        ? documentToHtml(source.document)
        : documentToMarkdown(source.document)
      : request.format === 'html'
        ? exportToHtml(source.bundle, `搜索：${request.target}`)
        : exportToMarkdown(source.bundle, `搜索：${request.target}`);

  if (request.out === null) {
    // Printed whole, so a pipe gets exactly the document and nothing else.
    options.writeDocument(document);
    return EXIT_WROTE;
  }

  try {
    await options.writeFile(request.out, document);
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : '未知原因';
    stderr(`写文件失败：${detail}`);
    return EXIT_USAGE;
  }
  stdout(`已导出到 ${request.out}`);
  return EXIT_WROTE;
};
