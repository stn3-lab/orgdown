/**
 * A finished task that has had time to settle (`F-LR-003` US3.2).
 *
 * The PRD's ask is that a task finished a while ago — a week, a month — invites
 * a look back at what it left behind. The fact it needs is already in the file:
 * finishing a task writes `CLOSED:` (`ADR-0041`), and a day that far behind
 * today is the whole condition.
 *
 * Two restraints, the same as every other nudge in this product (`ADR-0042`,
 * `ADR-0051`): **asked for** — the workspace's review reminder has to be on, so
 * nothing here runs for somebody who turned reminders off — and **once**, for
 * this session, because "you finished this a week ago" is a thing to say once
 * and then let the user decide about.
 */

/** A finished task, as a view can see it. */
export interface CompletedTask {
  /** Where it lives: the journal or a note. */
  readonly kind: 'journal' | 'note';
  /** Entry identifier, or note slug. */
  readonly id: string;
  /** What it is filed under: the entry's first line, or the note's title. */
  readonly label: string;
  /** What the task says. */
  readonly text: string;
  /** Day it was finished, `YYYY-MM-DD`, or `''` when the file does not say. */
  readonly closedDay: string;
}

/** What to show when a finished task is worth looking back at. */
export interface CompletedTaskNudge {
  /** Stable key, and what "already said" is remembered by. */
  readonly id: string;
  readonly kind: 'task';
  /** The task itself, so the reader knows what this is about. */
  readonly title: string;
  /** Why now: how long ago it was finished. */
  readonly detail: string;
  /** Where the review of it lives. */
  readonly href: string;
}

/**
 * How long after finishing a task the look back is offered.
 *
 * A week: long enough that the work has had a chance to show what it was worth,
 * short enough that the memory is still the author's. A month is the other
 * number the PRD names, and it is the one to use for somebody who wants less
 * interruption — this is the default, not the only honest answer.
 */
export const DEFAULT_REVIEW_AFTER_DAYS = 7;

/** Whole days between two local days, `YYYY-MM-DD`. */
const daysBetween = (earlier: string, later: string): number => {
  const from = Date.parse(`${earlier}T00:00:00Z`);
  const to = Date.parse(`${later}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) {
    return 0;
  }
  return Math.round((to - from) / 86_400_000);
};

/**
 * Which finished task is worth looking back at, if any.
 *
 * @param tasks - Finished tasks, as the task list hands them over.
 * @param options - Today, how long to wait, and what has already been said.
 * @returns The nudge, or `null`.
 */
export const completedTaskNudge = (
  tasks: readonly CompletedTask[],
  {
    today,
    afterDays = DEFAULT_REVIEW_AFTER_DAYS,
    seen,
  }: {
    readonly today: string;
    readonly afterDays?: number;
    readonly seen: ReadonlySet<string>;
  },
): CompletedTaskNudge | null => {
  const settled = tasks
    .filter((task) => task.closedDay !== '')
    .filter((task) => daysBetween(task.closedDay, today) >= afterDays)
    .filter((task) => task.text.trim() !== '')
    // The most recently finished first: the freshest memory is the one worth
    // revisiting, and two nudges in one session is a queue rather than a nudge.
    .sort((left, right) => right.closedDay.localeCompare(left.closedDay))
    .find(
      (task) =>
        !seen.has(
          `${task.kind}:${task.id}:${task.closedDay}:${task.text}`,
        ),
    );

  if (settled === undefined) {
    return null;
  }

  const days = daysBetween(settled.closedDay, today);
  return {
    id: `${settled.kind}:${settled.id}:${settled.closedDay}:${settled.text}`,
    kind: 'task',
    title: settled.text,
    detail: `完成于 ${settled.closedDay}，${days === 1 ? '一天' : `${days} 天`}了——看看它留下了什么。`,
    /*
     * The material is the document the task lives in, and its neighbourhood
     * comes along as related material (`US3.5`): the point of the look back is
     * what the work turned into, and that is written in whatever the task was
     * part of.
     */
    /*
     * `kind` and `id` rather than the journal's own `?entry=` parameter: that one
     * means "go and highlight this entry", and a review is a different request
     * that happens to be about the same document.
     */
    href: `/timeline?review=task&kind=${settled.kind}&id=${encodeURIComponent(settled.id)}`,
  };
};
