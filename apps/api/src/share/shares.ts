/**
 * The notes this workspace has published, and the tokens that reach them
 * (`F-OI-004`).
 *
 * A file of its own beside the workspace, the way `.orgdown/calendar.json` and
 * `.orgdown/my-day.json` are: the service owns it, the application writes it
 * through the service, and it is `0600` because it holds secrets. The tokens are
 * per note rather than one for everything, so revoking a link takes back one
 * page and leaves the others alone (`AC7`, `AC8`).
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { generateToken } from '../token.ts';

/** Where the published notes are recorded, relative to the workspace. */
export const SHARES_FILE = '.orgdown/shares.json';

/** One published note. */
export interface Share {
  /** The note's slug, which is also its address under the token. */
  readonly slug: string;
  /** The secret that reaches it. */
  readonly token: string;
  /** When it was first published, ISO, so a list can be read in order. */
  readonly createdAt: string;
  /**
   * When it stops working, ISO, or `null` for "until it is taken back"
   * (`F-OI-004` AC4).
   *
   * A deadline rather than a deletion: nothing has to run for an expiry to
   * happen, and a workspace nobody has opened for a month does not carry a
   * backlog of cleaning up. An expired share reads exactly like a missing one.
   */
  readonly expiresAt: string | null;
  /**
   * A salted hash of the password, or `null` when there is none (`AC3`).
   *
   * A hash rather than the password: this file says how to check a password, not
   * what it is.
   */
  readonly passwordHash: string | null;
  /**
   * Whether search engines may list this page (`F-OI-004` AC11).
   *
   * Off unless the publisher asked: the address is the secret, and a page that
   * turns up in a search result is a page whose secret has been spent. Turning
   * it on is a decision about *being found*, and it belongs to the person who
   * published — which is why it is a field on the share rather than a constant
   * in this file (`ADR-0066`).
   */
  readonly indexable: boolean;
}

/** What the file holds. */
interface SharesFile {
  readonly version: 1;
  readonly shares: readonly Share[];
}

/**
 * Reads the published notes.
 *
 * A missing file, a file somebody edited by hand, or an entry missing its token
 * all read as "not published": a broken settings file must never be the reason a
 * service crashes, and it must never be read as "published".
 *
 * @param workspace - Workspace root, or `null` when there is none.
 * @returns The published notes, oldest first.
 */
export const readShares = async (workspace: string | null): Promise<readonly Share[]> => {
  if (workspace === null) {
    return [];
  }

  let raw: string;
  try {
    raw = await readFile(join(workspace, SHARES_FILE), 'utf8');
  } catch {
    return [];
  }

  try {
    const parsed = JSON.parse(raw) as { readonly shares?: unknown };
    if (!Array.isArray(parsed.shares)) {
      return [];
    }
    return parsed.shares.flatMap((entry): Share[] => {
      if (typeof entry !== 'object' || entry === null) {
        return [];
      }
      const { slug, token, createdAt, expiresAt, passwordHash, indexable } = entry as Record<string, unknown>;
      if (typeof slug !== 'string' || slug.trim() === '' || typeof token !== 'string') {
        return [];
      }
      return [
        {
          slug: slug.trim(),
          token,
          createdAt: typeof createdAt === 'string' ? createdAt : '',
          expiresAt: typeof expiresAt === 'string' ? expiresAt : null,
          passwordHash: typeof passwordHash === 'string' ? passwordHash : null,
          // A file written before this existed is a page nobody offered to index.
          indexable: indexable === true,
        },
      ];
    });
  } catch {
    return [];
  }
};

/**
 * Writes the published notes.
 *
 * @param workspace - Workspace root.
 * @param shares - What to record.
 */
export const writeShares = async (
  workspace: string,
  shares: readonly Share[],
): Promise<void> => {
  const path = join(workspace, SHARES_FILE);
  await mkdir(dirname(path), { recursive: true });
  const file: SharesFile = { version: 1, shares };
  // The file holds secrets, so only the person who owns the workspace reads it.
  await writeFile(path, `${JSON.stringify(file, null, 2)}\n`, { mode: 0o600 });
};

/**
 * Publishes a note, keeping the token it already had.
 *
 * Idempotent on purpose: someone who shares the same note twice has not asked
 * for a new address, and a link that quietly stopped working because it was sent
 * again is the worst kind of surprise.
 *
 * @param workspace - Workspace root.
 * @param slug - The note to publish.
 * @param now - Clock, injected so a test can read the timestamp it wrote.
 * @returns The record, old or new.
 */
export const publishNoteShare = async (
  workspace: string,
  slug: string,
  now: () => Date = () => new Date(),
): Promise<Share> => {
  const shares = await readShares(workspace);
  const existing = shares.find((share) => share.slug === slug);
  if (existing !== undefined) {
    return existing;
  }

  const share: Share = {
    slug,
    token: generateToken(),
    createdAt: now().toISOString(),
    // Published for as long as the user leaves it published (`AC4`'s 永久).
    expiresAt: null,
    passwordHash: null,
    indexable: false,
  };
  await writeShares(workspace, [...shares, share]);
  return share;
};

/**
 * Changes what a published note promises, without changing its address.
 *
 * The edits a person actually makes after sending a link: close it on a date, or
 * put a password on it. The token stays, because the link they sent is the thing
 * they are adjusting (`AC7`).
 *
 * @param workspace - Workspace root.
 * @param slug - The note to change.
 * @param change - The new deadline, password hash and indexability; omitted keys
 *   are left alone.
 * @returns The record as it stands afterwards, or `null` when it is not published.
 */
export const updateNoteShare = async (
  workspace: string,
  slug: string,
  change: {
    readonly expiresAt?: string | null;
    readonly passwordHash?: string | null;
    readonly indexable?: boolean;
  },
): Promise<Share | null> => {
  const shares = await readShares(workspace);
  const existing = shares.find((share) => share.slug === slug);
  if (existing === undefined) {
    return null;
  }

  const next: Share = {
    ...existing,
    ...(change.expiresAt === undefined ? {} : { expiresAt: change.expiresAt }),
    ...(change.passwordHash === undefined ? {} : { passwordHash: change.passwordHash }),
    ...(change.indexable === undefined ? {} : { indexable: change.indexable }),
  };
  await writeShares(
    workspace,
    shares.map((share) => (share.slug === slug ? next : share)),
  );
  return next;
};

/**
 * Whether a published note's deadline has passed.
 *
 * @param share - The record.
 * @param now - Clock, injected so a test can stand on either side of the date.
 * @returns `true` when it must be treated as gone.
 */
export const isShareExpired = (share: Share, now: Date = new Date()): boolean =>
  share.expiresAt !== null && Date.parse(share.expiresAt) <= now.getTime();

/**
 * Takes a note back off the network.
 *
 * @param workspace - Workspace root.
 * @param slug - The note to stop publishing.
 */
export const revokeNoteShare = async (workspace: string, slug: string): Promise<void> => {
  const shares = await readShares(workspace);
  await writeShares(
    workspace,
    shares.filter((share) => share.slug !== slug),
  );
};

/**
 * Finds the note a token reaches.
 *
 * @param workspace - Workspace root, or `null`.
 * @param token - The token from the address.
 * @returns The slug, or `null` when no published note has that token.
 */
export const shareSlugForToken = async (
  workspace: string | null,
  token: string,
  now: Date = new Date(),
): Promise<string | null> => {
  const share = (await readShares(workspace)).find((entry) => entry.token === token);
  if (share === undefined) {
    return null;
  }
  // An expired link is a link that never existed: one place decides this, so a
  // page and its attachments cannot disagree about it.
  return isShareExpired(share, now) ? null : share.slug;
};

/**
 * The record a token names, without deciding anything about it.
 *
 * For the one caller that has to look past the deadline: the password form is
 * still a page a person may open, and asking to unlock something that expired
 * yesterday would be a strange way to learn about the deadline.
 *
 * @param workspace - Workspace root, or `null`.
 * @param token - The token from the address.
 * @returns The record, or `null`.
 */
export const shareForToken = async (
  workspace: string | null,
  token: string,
): Promise<Share | null> =>
  (await readShares(workspace)).find((share) => share.token === token) ?? null;
