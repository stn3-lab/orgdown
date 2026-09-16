/// <reference types="vite/client" />

/**
 * Client-safe environment variables for the OrgDown web app.
 *
 * SECURITY: never declare a secret here. Every `VITE_*` variable is inlined
 * into the browser bundle and is therefore public. Server-side credentials live
 * in the monorepo root `.env.local`. See `docs/guides/secrets-management.md`.
 */
interface ImportMetaEnv {
  /** Runtime environment of the client build. */
  readonly VITE_APP_ENV?: 'development' | 'test' | 'production';
  /** Base URL of the OrgDown API. */
  readonly VITE_API_BASE_URL?: string;
  /** Enables verbose client-side logging. */
  readonly VITE_DEBUG?: 'true' | 'false';
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
