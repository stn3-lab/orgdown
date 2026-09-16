/**
 * The symbol each list wears, wherever a list is named (`F-TPM-001`).
 *
 * The rail and the narrow-screen switcher draw the same four lists, so the
 * symbol is decided once here instead of in each place that names them.
 */

import { CalendarDays, Hourglass, ListTodo, Star, Sun } from 'lucide-react';
import type { TaskListView } from '../model/task-lists';

export const TASK_VIEW_ICONS: Readonly<Record<TaskListView, typeof Sun>> = {
  'my-day': Sun,
  planned: CalendarDays,
  // What is not moving: the agenda's third question (`ADR-0146`).
  waiting: Hourglass,
  important: Star,
  all: ListTodo,
};
