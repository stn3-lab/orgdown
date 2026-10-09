/**
 * The HTTP-facing half of transcription (`F-CI-005`).
 *
 * Validation and answers live here; reading the file and running the program
 * are injected, so the rules — which paths may be transcribed, what a missing
 * transcriber says — are testable without either.
 */

import type { HandlerResult } from '../http.ts';

/** Body accepted by the transcribe endpoint. */
export interface TranscribeBody {
  /** Workspace-relative path of the audio file. */
  readonly path?: unknown;
}

/** What the endpoint needs to know. */
export interface TranscribeContext {
  /** Workspace the attachment lives in, or `null` when none is configured. */
  readonly workspace: string | null;
  /** Whether a transcriber has been configured at all. */
  readonly isConfigured: boolean;
  /**
   * Why none was chosen, when the reason is not "nothing is configured"
   * (`ADR-0185`).
   *
   * Two plugins claiming the port is the case: the application does not choose
   * between two engines the user installed, and the sentence says how to settle
   * it.
   */
  readonly refusal?: string | null | undefined;
  /**
   * Runs the transcriber.
   *
   * Resolves `null` when the file is not there, and throws with a message a
   * user can act on when the program itself fails.
   */
  readonly transcribe: (path: string) => Promise<string | null>;
}

/**
 * Reports whether a path may be transcribed.
 *
 * Only the attachments directory: transcription runs a program of the user's
 * choosing over a file, and "any file in the workspace" would hand it their
 * notes as well.
 *
 * @param path - Workspace-relative path.
 * @returns `true` when the path is an attachment.
 */
export const isTranscribablePath = (path: string): boolean =>
  path.startsWith('journal/attachments/') &&
  !path.includes('..') &&
  !path.startsWith('/') &&
  !path.includes('\\') &&
  path.length > 'journal/attachments/'.length;

/**
 * Transcribes one attachment.
 * @param body - Parsed request body.
 * @param context - Workspace, configuration and the runner.
 * @returns Status and body to send.
 */
export const handleTranscribe = async (
  body: TranscribeBody,
  context: TranscribeContext,
): Promise<HandlerResult> => {
  if (typeof body.path !== 'string' || !isTranscribablePath(body.path)) {
    return {
      status: 400,
      body: { error: 'path must name a file under journal/attachments/.' },
    };
  }

  if (context.workspace === null) {
    return {
      status: 409,
      body: {
        error:
            /* One refusal, one way of saying it (`ADR-0259`). */
            '这个服务还不知道你的工作区在哪，所以没有文件可读。' +
            '用 ORGDOWN_WORKSPACE 指向你的笔记目录再启动它。',
      },
    };
  }

  if (!context.isConfigured) {
    return {
      status: 503,
      body: {
        error:
          context.refusal ??
          '还没有选转写程序：在「设置 ▸ 转写」里填一个本机程序的命令（例如 whisper.cpp 的 ' +
            'whisper-cli，或 mlx_whisper），它只在这台机器上跑，音频不会发到任何地方。',
      },
    };
  }

  try {
    const text = await context.transcribe(body.path);
    if (text === null) {
      return { status: 404, body: { error: '附件不在了。' } };
    }
    if (text === '') {
      return { status: 502, body: { error: '转写程序没有给出文本。' } };
    }
    return { status: 200, body: { text } };
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : '未知原因';
    return { status: 502, body: { error: `转写失败：${detail}` } };
  }
};
