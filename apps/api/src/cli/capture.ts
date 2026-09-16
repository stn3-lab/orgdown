/**
 * The capture command, without the process around it.
 *
 * Everything the command touches — the environment, standard input, the
 * writer, the two output streams — arrives as an argument, so the behaviour a
 * script depends on (exit codes, where the text came from, what is printed) is
 * testable without spawning anything.
 */

import type { CaptureOutcome } from '../capture/journal-capture.ts';
import type { CaptureRequest } from './args.ts';

/** Exit codes the command promises to scripts. */
export const EXIT_OK = 0;
/** The capture could not be written. */
export const EXIT_WRITE_FAILED = 1;
/** The invocation or the configuration was unusable. */
export const EXIT_USAGE = 2;

/** What {@link runCapture} needs from its surroundings. */
export interface CaptureRunOptions {
  readonly request: CaptureRequest;
  /** Environment the workspace may be named in. */
  readonly env: NodeJS.ProcessEnv;
  /** Whether a person is at the other end, so waiting for input would hang. */
  readonly stdinIsInteractive: boolean;
  /** Reads standard input, when it is needed. */
  readonly readStdin: () => Promise<string>;
  /** Performs the write; the real one appends to the workspace journal. */
  readonly write: (options: {
    readonly workspace: string;
    readonly text: string;
    readonly context: CaptureRequest['context'];
  }) => Promise<CaptureOutcome>;
  readonly stdout: (line: string) => void;
  readonly stderr: (line: string) => void;
}

/**
 * Composes the text to store.
 *
 * Words on the command line come first and standard input after them, so
 * `echo a paragraph | orgdown capture 关于这段` reads as "about this, and here
 * is the paragraph".
 *
 * @param request - Parsed request.
 * @param stdinText - What standard input held, when it was read.
 * @returns The text, or `null` when there is nothing to store.
 */
const composeText = (request: CaptureRequest, stdinText: string): string | null => {
  const parts = [request.text ?? '', stdinText].map((part) => part.trim()).filter((part) => part !== '');
  return parts.length === 0 ? null : parts.join('\n');
};

/**
 * Runs the capture command.
 * @param options - Request, surroundings and writer.
 * @returns The exit code.
 */
export const runCapture = async (options: CaptureRunOptions): Promise<number> => {
  const { request, env, stdout, stderr } = options;
  const workspace = request.workspace ?? env.ORGDOWN_WORKSPACE?.trim() ?? null;

  if (workspace === null || workspace === '') {
    stderr('没有可写入的工作区：用 --workspace <目录> 指定，或设置 ORGDOWN_WORKSPACE。');
    return EXIT_USAGE;
  }

  /*
   * Standard input is read when it was asked for, and otherwise when it is a
   * pipe — the unix convention. A terminal means a person is waiting, so
   * nothing is read from it: the command answers instead of hanging.
   */
  const needsStdin = request.readStdin || (request.text === null && !options.stdinIsInteractive);
  const stdinText = needsStdin ? await options.readStdin() : '';
  const text = composeText(request, stdinText);
  if (text === null) {
    stderr('没有内容可记：把文字写在命令后面，或用 --stdin 从标准输入读取。');
    return EXIT_USAGE;
  }

  try {
    const outcome = await options.write({ workspace, text, context: request.context });
    stdout(
      request.asJson
        ? JSON.stringify(outcome)
        : `已记入 ${outcome.bucket}`,
    );
    return EXIT_OK;
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : '未知原因';
    stderr(`写入失败：${detail}`);
    return EXIT_WRITE_FAILED;
  }
};
