/**
 * A clip from a page (`F-CI-002` US-CI-002.3, `ADR-0249`).
 *
 * A bookmarklet runs **inside somebody else's page**, so its request carries
 * that page's origin — exactly the caller `ADR-0023`'s guard exists to turn
 * away, and rightly: a page the user has open must not be able to write into
 * their journal. This route is the one door that answers anyway, and what makes
 * that safe is a **token the workspace owns**:
 *
 * * `POST /clip` with the right token is accepted; with a wrong one, a missing
 *   one, or none at all it is refused the way every other route refuses a page;
 * * the network never reaches it (`ADR-0239`: the socket's address decides);
 * * nothing here can *read the token back out* — a page may use a token it was
 *   given and never fetch one.
 *
 * The token is a file rather than a setting (`.orgdown/clip-token` beside the
 * workspace), which is the same shape every other secret in this product has:
 * the application writes it, a person can read it, and deleting it closes the
 * door (`ADR-0002` — it is a fact in a file, not a table in a program).
 */

import { timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CLIP_TOKEN_FILE } from '@orgdown/orgdown-core';
import type { HandlerResult } from '../http.ts';
import type { CaptureOutcome, JournalCaptureOptions } from './journal-capture.ts';

/** Where the workspace keeps the token a bookmarklet carries (`ADR-0256`). */
export { CLIP_TOKEN_FILE };

/**
 * Largest clip we accept — the same ceiling a capture has (`ADR-0012`).
 *
 * A clip is a paragraph somebody selected, not a book: a page that sends more
 * than this is either a mistake or a script, and either way writing 5 MB into
 * somebody's journal is not the answer.
 */
const MAX_CLIP_CHARACTERS = 20_000;

/** Body accepted by the clip endpoint. */
export interface ClipBody {
  readonly token?: unknown;
  readonly url?: unknown;
  readonly title?: unknown;
  readonly text?: unknown;
}

/** What the clip endpoint needs to know. */
export interface ClipContext {
  /** Directory the journal lives in, or `null` when the user has not chosen one. */
  readonly workspace: string | null;
  /** Performs the write; injectable so the transport stays testable. */
  readonly capture: (options: JournalCaptureOptions) => Promise<CaptureOutcome>;
  /** Reads the workspace's token; injectable for the same reason. */
  readonly readToken?: (workspace: string | null) => Promise<string | null>;
}

/**
 * Reads the token a bookmarklet has to carry.
 *
 * A file that is missing, unreadable or empty means "clipping is not set up",
 * which is a refusal rather than an error: nothing here should invent a token,
 * because a token the caller could have guessed is not a token.
 *
 * @param workspace - Workspace directory, or `null`.
 * @returns The token, or `null` when there is none.
 */
export const readClipToken = async (workspace: string | null): Promise<string | null> => {
  if (workspace === null) {
    return null;
  }
  try {
    const text = await readFile(join(workspace, CLIP_TOKEN_FILE), 'utf8');
    const token = text.trim();
    return token === '' ? null : token;
  } catch {
    return null;
  }
};

/**
 * Whether two secrets are the same, without the comparison saying where they
 * differ.
 *
 * The lengths are compared first because `timingSafeEqual` refuses two buffers
 * of different sizes — which is itself a fact about the guess, and an
 * acceptable one: the length of a token is not the secret.
 *
 * @param given - What the caller sent.
 * @param expected - What the workspace holds.
 * @returns Whether they are the same string.
 */
export const sameSecret = (given: string, expected: string): boolean => {
  const left = Buffer.from(given, 'utf8');
  const right = Buffer.from(expected, 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
};

/** One reason a clip is refused, and the sentence a person reads. */
const REFUSED_TOKEN =
  '剪藏令牌不对，或者这个工作区还没有设置剪藏。在 OrgDown 的设置 ▸ 剪藏里生成一个书签再试。';

/**
 * The text a clip becomes.
 *
 * The **source is visible in the entry** — as an Org link, which is how this
 * product writes a reference everywhere else — because a quotation whose
 * author is invisible is a quotation nobody can check. The selection, when
 * there is one, follows it as the entry's body.
 *
 * Brackets in a label would end the link early, so they are dropped from the
 * title; brackets in the URL are percent-encoded, which is what a browser does
 * with them anyway.
 *
 * @param url - The page.
 * @param title - Its title, possibly empty.
 * @param selection - What was selected, possibly empty.
 * @returns The entry's content.
 */
export const clipEntryText = (url: string, title: string, selection: string): string => {
  const href = url.replace(/[[\]]/gu, (bracket) => (bracket === '[' ? '%5B' : '%5D'));
  const label = title.replace(/[[\]]/gu, '').trim();
  const link = label === '' ? `[[${href}]]` : `[[${href}][${label}]]`;
  return selection === '' ? link : `${link}\n${selection}`;
};

/**
 * Validates a clip request and writes it.
 *
 * The order matters and is the decision: **the token is checked before the body
 * is looked at**, so a caller without one learns nothing about this route — not
 * whether a workspace is configured, not what the limits are, not whether
 * clipping is set up at all.
 *
 * @param body - Parsed request body.
 * @param context - Workspace, writer and token reader.
 * @returns Status and body to send.
 */
export const handleClip = async (body: ClipBody, context: ClipContext): Promise<HandlerResult> => {
  const given = typeof body.token === 'string' ? body.token.trim() : '';
  const expected = await (context.readToken ?? readClipToken)(context.workspace);
  if (given === '' || expected === null || !sameSecret(given, expected)) {
    return { status: 403, body: { error: REFUSED_TOKEN } };
  }

  const url = typeof body.url === 'string' ? body.url.trim() : '';
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { status: 400, body: { error: '剪藏要带上地址（http 或 https）。' } };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { status: 400, body: { error: '剪藏只收 http 或 https 的地址。' } };
  }

  const title = typeof body.title === 'string' ? body.title : '';
  const selection = typeof body.text === 'string' ? body.text.trim() : '';
  const text = clipEntryText(parsed.href, title, selection);
  if (text.length > MAX_CLIP_CHARACTERS) {
    return {
      status: 400,
      body: {
        error: `这段剪藏太长了（${String(text.length)} 字，上限 ${String(
          MAX_CLIP_CHARACTERS,
        )} 字）——剪一段，不要剪一整本书。`,
      },
    };
  }

  if (context.workspace === null) {
    return {
      status: 409,
      body: { error: '没有配置工作区，所以没有地方可写。' },
    };
  }

  try {
    const outcome = await context.capture({
      workspace: context.workspace,
      text,
      context: {
        sourceUrl: parsed.href,
        capturedWindow: title,
      },
    });
    return { status: 200, body: outcome };
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : 'unknown error';
    return { status: 500, body: { error: `剪藏没有写进去：${detail}` } };
  }
};
