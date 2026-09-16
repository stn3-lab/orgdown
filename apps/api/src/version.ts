/**
 * Which OrgDown this host is (`ADR-0143`).
 *
 * A plugin's manifest may say which versions of the application it was written
 * against (`engines.orgdown`), and something has to answer "which version are
 * we". The answer is one string, and it has three sources, in this order:
 *
 * 1. `ORGDOWN_VERSION` — set by whoever started this process. The desktop shell
 *    passes its own `app.getVersion()`, which is the version the user installed
 *    and the only one that is true for a shipped application.
 * 2. {@link APP_VERSION} — the constant below, for `pnpm dev` and for anything
 *    else that starts the bridge on its own.
 *
 * The constant is a constant rather than a `package.json` read on purpose: this
 * file is bundled into one `server.js` for the desktop application, and a
 * relative read of a file that is not there would answer "unknown version",
 * which is worse than a number that a test keeps honest
 * (`version.test.ts` fails when a release bumps the packages and not this line).
 */

/**
 * The application version, in step with every `package.json` in this workspace.
 *
 * Kept here rather than read at runtime because the bundle has no package to
 * read (`scripts/build-service.mjs`).
 */
export const APP_VERSION = '0.1.0';

/** What `engines.orgdown` is compared against. */
export const hostVersionOf = (env: NodeJS.ProcessEnv = process.env): string =>
  env.ORGDOWN_VERSION?.trim() || APP_VERSION;
