/**
 * The HTTP-facing half of capture without a window (`F-CI-004`, `ADR-0012`).
 *
 * Validation happens here and writing happens somewhere else, so the rules a
 * caller can violate are testable without touching a disk — and so the same
 * rules apply whichever client posts: the desktop shell today, the command line
 * later (`F-CI-004.3`).
 */

import type { HandlerResult } from '../http.ts';
import type { CaptureOutcome, JournalCaptureOptions } from './journal-capture.ts';

/** Largest capture we accept, so a client cannot post a book. */
const MAX_CAPTURE_CHARACTERS = 20_000;

/** Body accepted by the capture endpoint. */
export interface CaptureBody {
  readonly text?: unknown;
  readonly sourceUrl?: unknown;
  readonly capturedFrom?: unknown;
  readonly capturedApp?: unknown;
  readonly capturedWindow?: unknown;
}

/** What the capture endpoint needs to know. */
export interface CaptureContext {
  /**
   * Directory the journal lives in, or `null` when the user has not chosen one.
   *
   * The client cannot supply this: a browser has no path for the folder it is
   * reading, so the answer comes from configuration (`ORGDOWN_WORKSPACE`) or
   * there is no answer at all.
   */
  readonly workspace: string | null;
  /** Performs the write; injectable so the transport stays testable. */
  readonly capture: (options: JournalCaptureOptions) => Promise<CaptureOutcome>;
}

/**
 * Validates a capture request.
 * @param body - Parsed request body.
 * @returns A message describing the problem, or `null` when it is usable.
 */
const describeBodyProblem = (body: CaptureBody): string | null => {
  if (typeof body.text !== 'string' || body.text.trim() === '') {
    return 'text must be a non-empty string.';
  }
  if (body.text.length > MAX_CAPTURE_CHARACTERS) {
    return `text must be at most ${MAX_CAPTURE_CHARACTERS} characters.`;
  }

  const optional = ['sourceUrl', 'capturedFrom', 'capturedApp', 'capturedWindow'] as const;
  for (const field of optional) {
    const value = body[field];
    if (value !== undefined && typeof value !== 'string') {
      return `${field} must be a string when present.`;
    }
  }

  return null;
};

/**
 * Reads an optional string field.
 * @param value - Raw value.
 * @returns The value, or `null` when it was not supplied.
 */
const optionalString = (value: unknown): string | null =>
  typeof value === 'string' ? value : null;

/**
 * Stores a capture in the workspace journal.
 * @param body - Parsed request body.
 * @param context - Workspace and writer.
 * @returns Status and body to send.
 */
export const handleCapture = async (
  body: CaptureBody,
  context: CaptureContext,
): Promise<HandlerResult> => {
  const problem = describeBodyProblem(body);
  if (problem !== null) {
    return { status: 400, body: { error: problem } };
  }

  if (context.workspace === null) {
    return {
      status: 409,
      body: {
        /*
         * The language the rest of the refusals beside this one speak: the same
         * situation in the calendar routes answers in Chinese, and a bridge that
         * says the same thing two ways is a bridge whose sentences cannot be
         * searched for (`ADR-0259`).
         */
        error:
          '这个服务还不知道你的工作区在哪，所以没有地方写这一条。' +
          '用 ORGDOWN_WORKSPACE 指向你的笔记目录再启动它。',
      },
    };
  }

  try {
    const outcome = await context.capture({
      workspace: context.workspace,
      text: body.text as string,
      context: {
        sourceUrl: optionalString(body.sourceUrl),
        capturedFrom: optionalString(body.capturedFrom),
        capturedApp: optionalString(body.capturedApp),
        capturedWindow: optionalString(body.capturedWindow),
      },
    });
    return { status: 200, body: outcome };
  } catch (cause) {
    // The message is the actionable part — a full disk and a missing directory
    // are different things for the user to do something about.
    const detail = cause instanceof Error ? cause.message : 'unknown error';
    return { status: 500, body: { error: `The capture could not be written: ${detail}` } };
  }
};
