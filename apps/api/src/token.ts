import { randomBytes } from 'node:crypto';

/**
 * Makes the secret that keeps a published address unguessable.
 *
 * Sixteen random bytes, written as hex: long enough that guessing one is not a
 * thing that happens, and short enough to read out loud. Not a UUID — this is a
 * secret rather than an identifier, so what matters is the entropy, not the
 * shape. One function for every published route, because "how much entropy" is
 * not a question two features should answer differently.
 *
 * @returns A fresh token.
 */
export const generateToken = (): string => randomBytes(16).toString('hex');
