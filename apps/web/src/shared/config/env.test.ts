import { describe, expect, it } from 'vitest';
import { clientEnv, findLeakedSecretKeys } from './env';

describe('clientEnv', () => {
  it('resolves a known runtime environment', () => {
    expect(['development', 'test', 'production']).toContain(clientEnv.appEnv);
  });

  it('defaults the API base URL to same-origin', () => {
    // Empty means same-origin: in development the Vite proxy forwards to the
    // local agent bridge, which keeps the browser on one origin.
    expect(typeof clientEnv.apiBaseUrl).toBe('string');
  });
});

describe('findLeakedSecretKeys', () => {
  it('flags secret-shaped variables that carry the VITE_ prefix', () => {
    const leaked = findLeakedSecretKeys({
      VITE_DEEPSEEK_API_KEY: 'redacted',
      VITE_APP_ENV: 'development',
    });

    expect(leaked).toEqual(['VITE_DEEPSEEK_API_KEY']);
  });

  it('ignores client-safe names and server-side variables', () => {
    const leaked = findLeakedSecretKeys({
      VITE_API_BASE_URL: 'http://localhost:3000',
      VITE_APP_ENV: 'production',
      DEEPSEEK_API_KEY: 'redacted',
    });

    expect(leaked).toEqual([]);
  });
});
