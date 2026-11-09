/**
 * Marks a navigation that asks for the application's configured home rather
 * than the generic start address, which may resume the last document.
 */
export const APP_HOME_STATE = { appHome: true } as const;

/**
 * Reads whether a route state asks for the configured application home.
 *
 * Route state is external input, so the shape is checked rather than trusted.
 *
 * @param state - The router location state.
 * @returns Whether this navigation explicitly asks for the application home.
 */
export const requestsAppHome = (state: unknown): boolean => {
  if (typeof state !== 'object' || state === null || !('appHome' in state)) {
    return false;
  }
  return (state as { readonly appHome?: unknown }).appHome === true;
};
