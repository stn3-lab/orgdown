/**
 * The password on a published note (`F-OI-004` AC3).
 *
 * The workspace file says how to *check* a password, never what it is: scrypt
 * with a per-share salt, written as `salt:digest` in hex. Node's own `crypto` is
 * enough — a password on one page does not need a library, and adding one would
 * be adding a dependency to a file that already holds the answer.
 *
 * The unlock is stateless. What a browser is given after typing the password is
 * an HMAC of the share's token keyed by the password hash: nobody can compute it
 * from the address alone (that would make the password decorative), nothing has
 * to be stored, and restarting the service does not log anyone out.
 */

import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

/** Length of the derived key, in bytes. */
const KEY_LENGTH = 32;

/**
 * Hashes a password.
 *
 * @param password - What the user typed.
 * @returns `salt:digest`, hex, to be stored as it is.
 */
export const hashPassword = (password: string): string => {
  const salt = randomBytes(16).toString('hex');
  const digest = scryptSync(password, salt, KEY_LENGTH).toString('hex');
  return `${salt}:${digest}`;
};

/**
 * Checks a password against what is stored.
 *
 * @param password - What the user typed.
 * @param stored - The `salt:digest` from the workspace file.
 * @returns `true` when it matches.
 */
export const verifyPassword = (password: string, stored: string): boolean => {
  const [salt, digest] = stored.split(':');
  if (salt === undefined || digest === undefined || salt === '' || digest === '') {
    return false;
  }
  const expected = Buffer.from(digest, 'hex');
  const actual = scryptSync(password, salt, expected.length === 0 ? KEY_LENGTH : expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};

/**
 * The value a browser keeps after unlocking a share.
 *
 * Keyed by the password hash, because that is a secret the address does not
 * carry: anyone who has the link still cannot mint this, and anyone who has the
 * password can be given it again after a restart.
 *
 * @param token - The share's token.
 * @param stored - The share's password hash.
 * @returns The cookie value.
 */
export const unlockTicket = (token: string, stored: string): string =>
  createHmac('sha256', stored).update(token).digest('hex');

/**
 * Whether a cookie is the ticket for this share.
 *
 * @param cookie - The value the browser sent, when it sent one.
 * @param token - The share's token.
 * @param stored - The share's password hash.
 * @returns `true` when it was unlocked in this browser.
 */
export const isUnlocked = (
  cookie: string | null | undefined,
  token: string,
  stored: string,
): boolean => {
  if (cookie === null || cookie === undefined || cookie === '') {
    return false;
  }
  const expected = Buffer.from(unlockTicket(token, stored), 'utf8');
  const actual = Buffer.from(cookie, 'utf8');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};

/**
 * Reads one cookie out of a request's header.
 *
 * @param header - The `Cookie` header, when there was one.
 * @param name - The cookie to find.
 * @returns Its value, or `null`.
 */
export const readCookie = (
  header: string | undefined,
  name: string,
): string | null => {
  if (header === undefined) {
    return null;
  }
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) {
      return rest.join('=');
    }
  }
  return null;
};
