/**
 * Client-side environment configuration for the OrgDown web app.
 *
 * SECURITY: Vite inlines every `VITE_*` variable into the browser bundle, so
 * any value carrying that prefix is public. Only non-sensitive configuration
 * belongs in this module. There is no AI key to place here at all: intelligence
 * runs through the local agent bridge, which holds no credentials
 * (`ADR-0008`). See `docs/guides/secrets-management.md`.
 */

/** Deployment environments recognised by the client. */
export type AppEnvironment = 'development' | 'test' | 'production';

/** Validated, immutable client configuration. */
export interface ClientEnv {
  readonly appEnv: AppEnvironment;
  readonly apiBaseUrl: string;
  readonly debug: boolean;
  /**
   * Development dataset to boot with, or `''` for the real workspace.
   *
   * `VITE_WORKSPACE_SEED=demo pnpm dev` opens a copy of the shipped dataset in
   * its own browser database, so a session can be poked at without touching the
   * workspace the user actually has (`docs/guides/dev-datasets.md`).
   */
  readonly workspaceSeed: string;
}

/**
 * Keys matching this shape are treated as secrets and must never reach the
 * browser, even though the `VITE_` prefix is technically allowed by Vite.
 */
const SECRET_LIKE_KEY_PATTERN = /(API_?KEY|SECRET|ACCESS_?TOKEN|_TOKEN)$/i;

const APP_ENVIRONMENTS = ['development', 'test', 'production'] as const;

/**
 * Empty means same-origin. In development the Vite proxy forwards `/agents` to
 * the bridge, which keeps the browser on one origin and avoids CORS on a
 * service that spawns processes.
 */
const DEFAULT_API_BASE_URL = '';

/**
 * Parses a boolean environment flag.
 * @param value - Raw environment value.
 * @param fallback - Value used when the variable is unset or empty.
 * @returns The parsed boolean.
 */
const parseBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined || value === '') {
    return fallback;
  }
  return value === 'true' || value === '1';
};

/**
 * Validates `VITE_APP_ENV` and derives a default from the build mode.
 * @param raw - Raw `VITE_APP_ENV` value.
 * @returns The resolved environment.
 * @throws {Error} If the value is present but not a known environment.
 */
const resolveAppEnvironment = (raw: string | undefined): AppEnvironment => {
  if (raw === undefined || raw === '') {
    return import.meta.env.PROD ? 'production' : 'development';
  }
  if (!(APP_ENVIRONMENTS as readonly string[]).includes(raw)) {
    throw new Error(
      `Invalid VITE_APP_ENV "${raw}". Expected one of: ${APP_ENVIRONMENTS.join(', ')}.`,
    );
  }
  return raw as AppEnvironment;
};

/**
 * Lists environment variables that look like secrets but are exposed to the
 * client through the `VITE_` prefix.
 * @param env - Environment record to inspect; defaults to `import.meta.env`.
 * @returns Names of the offending variables, in declaration order.
 */
export const findLeakedSecretKeys = (
  env: Record<string, unknown> = import.meta.env as unknown as Record<string, unknown>,
): readonly string[] =>
  Object.keys(env).filter((key) => key.startsWith('VITE_') && SECRET_LIKE_KEY_PATTERN.test(key));

/**
 * Fails fast when a secret-shaped variable would be shipped to the browser.
 * Called during application bootstrap as a defence-in-depth check.
 * @throws {Error} If any secret-shaped `VITE_*` variable is present.
 */
export const assertNoSecretsInClientEnv = (): void => {
  const leakedKeys = findLeakedSecretKeys();
  if (leakedKeys.length > 0) {
    throw new Error(
      'Secret-shaped environment variables must not be exposed to the client: ' +
        `${leakedKeys.join(', ')}. Move them to the server-side env file ` +
        '(see docs/guides/secrets-management.md).',
    );
  }
};

/** Validated client configuration, resolved once at module load. */
export const clientEnv: ClientEnv = Object.freeze({
  appEnv: resolveAppEnvironment(import.meta.env.VITE_APP_ENV),
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL,
  debug: parseBoolean(import.meta.env.VITE_DEBUG, false),
  workspaceSeed: import.meta.env.VITE_WORKSPACE_SEED || '',
});
