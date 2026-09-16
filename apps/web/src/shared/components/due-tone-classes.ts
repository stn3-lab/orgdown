import type { DueTone } from '@/shared/lib/date/task-due';

/**
 * How loudly a date is stated, wherever a date is shown (`F-TPM-001`).
 *
 * One map rather than one per surface: a list row and a board card that
 * coloured "overdue" differently would be telling the user two things about the
 * same day. Whole class names, because Tailwind reads the source.
 */
export const DUE_TONE_CLASSES: Readonly<Record<DueTone, string>> = {
  overdue: 'text-functional-error',
  today: 'text-brand-primary',
  soon: 'text-text-secondary',
  later: 'text-text-disabled',
  none: 'text-text-disabled',
};
