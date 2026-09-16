import type { ReactNode } from 'react';
import { MyDayContext, useOwnedMyDay } from './my-day-context';

/**
 * Shares one today's list with everything below it (`F-TPM-001`).
 *
 * The rail shows how much of it there is while the task rows are what change
 * it, so the two have to read the same value: read separately, the rail would
 * keep yesterday's count until the page was reloaded.
 *
 * @param props - The subtree that reads the list.
 * @returns The provider element.
 */
export const MyDayProvider = ({ children }: { readonly children: ReactNode }) => (
  <MyDayContext.Provider value={useOwnedMyDay(true)}>{children}</MyDayContext.Provider>
);
