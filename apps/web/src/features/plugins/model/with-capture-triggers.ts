/**
 * The one place a capture is noticed (`F-DP-003`, `ADR-0134`).
 *
 * Every surface that writes an entry — the composer, the capture window, a
 * promotion, an appointment — goes through `JournalRepository.capture`, so the
 * seam is a decorator rather than six call sites: whoever writes through this
 * repository reports the entry, and the loop decides what to do about it.
 *
 * The repository a plugin's own proposed entries are written through is the
 * **undecorated** one, which is what makes the loop finite: an entry a plugin
 * asked for is an entry, but it is not an event.
 */

import type { JournalRepository } from '@/entities/journal-entry/api/journal-repository';
import type { PluginCaptureEvent } from '@/shared/api/plugin-bridge';

/**
 * Reports every entry written through this repository.
 *
 * @param repository - The ordinary repository.
 * @param onCapture - Called after an entry lands, with what landed.
 * @returns A repository with the same behaviour and one extra report.
 */
export const withCaptureTriggers = (
  repository: JournalRepository,
  onCapture: (capture: PluginCaptureEvent) => void,
): JournalRepository => ({
  ...repository,
  capture: async (content, context, options) => {
    const written = await repository.capture(content, context, options);
    if (written !== null) {
      /*
       * The day is the entry's own, not "today": the calendar writes entries
       * into the day they are *about* (`ADR-0028`), and a plugin told the wrong
       * day would be told something the file does not say.
       */
      onCapture({ id: written.id, day: written.day, content });
    }
    return written;
  },
});
