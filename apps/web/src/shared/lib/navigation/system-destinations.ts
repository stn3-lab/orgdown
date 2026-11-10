import {
  BookText,
  Clock3,
  ListTodo,
  NotebookPen,
  Settings,
  type LucideIcon,
} from 'lucide-react';

/** The material the window gives a system page's work area. */
export type SystemContentSurface = 'card' | 'stage';

/** The contextual map a destination may add beneath its primary row. */
export type SystemDestinationContext = 'notes' | 'tasks' | 'settings';

/** How a destination participates in the application's navigation. */
export type SystemDestinationKind = 'primary' | 'secondary' | 'utility';

/** One address owned by the application shell rather than by a document. */
export interface SystemDestination {
  /** Stable identity used by navigation and page composition. */
  readonly id: string;
  /** The canonical address. */
  readonly path: string;
  /** The one label the rail, compact bar and commands use. */
  readonly label: string;
  /** The one icon every navigation surface uses. */
  readonly icon: LucideIcon;
  /** Where this destination belongs in the shell. */
  readonly kind: SystemDestinationKind;
  /** The material used by the route itself. */
  readonly surface: SystemContentSurface;
  /** The material used below the route, when a descendant is open. */
  readonly descendantSurface: SystemContentSurface;
  /** The contextual map that belongs to this destination. */
  readonly context?: SystemDestinationContext;
  /** The command's familiar chord, when it has one. */
  readonly shortcut?: string;
}

/**
 * Every destination the window owns.
 *
 * This is the single source for labels, icons, paths, navigation order and the
 * work-surface material. Documents are not destinations: a note is content
 * opened from the notes destination and is represented by a document tab.
 */
export const SYSTEM_DESTINATIONS = {
  journal: {
    id: 'journal',
    path: '/timeline',
    label: '随记',
    icon: BookText,
    kind: 'primary',
    surface: 'card',
    descendantSurface: 'card',
    shortcut: 'Mod+1',
  },
  notes: {
    id: 'notes',
    path: '/notes',
    label: '文稿',
    icon: NotebookPen,
    kind: 'primary',
    surface: 'stage',
    descendantSurface: 'card',
    context: 'notes',
    shortcut: 'Mod+3',
  },
  tasks: {
    id: 'tasks',
    path: '/tasks',
    label: '待办',
    icon: ListTodo,
    kind: 'primary',
    surface: 'card',
    descendantSurface: 'card',
    context: 'tasks',
    shortcut: 'Mod+2',
  },
  insight: {
    id: 'insight',
    path: '/insight',
    label: '光阴',
    icon: Clock3,
    kind: 'secondary',
    surface: 'card',
    descendantSurface: 'card',
    shortcut: 'Mod+4',
  },
  settings: {
    id: 'settings',
    path: '/settings',
    label: '设置',
    icon: Settings,
    kind: 'utility',
    surface: 'card',
    descendantSurface: 'card',
    context: 'settings',
    shortcut: 'Mod+,',
  },
} as const satisfies Record<string, SystemDestination>;

/** Every destination, in the shell's reading order. */
export const SYSTEM_DESTINATION_LIST: readonly SystemDestination[] = [
  SYSTEM_DESTINATIONS.journal,
  SYSTEM_DESTINATIONS.notes,
  SYSTEM_DESTINATIONS.tasks,
  SYSTEM_DESTINATIONS.insight,
  SYSTEM_DESTINATIONS.settings,
];

/** The three destinations that stand together in the primary navigation. */
export const PRIMARY_SYSTEM_DESTINATIONS: readonly SystemDestination[] = [
  SYSTEM_DESTINATIONS.journal,
  SYSTEM_DESTINATIONS.notes,
  SYSTEM_DESTINATIONS.tasks,
];

/** A resolved shell address. */
export interface SystemLocation {
  /** The destination that owns this address. */
  readonly destination: SystemDestination;
  /** Whether the address is the destination itself rather than a descendant. */
  readonly isRoot: boolean;
  /** The material the work area should use at this address. */
  readonly surface: SystemContentSurface;
}

/**
 * Removes the trailing slash React Router allows without changing the root.
 *
 * @param pathname - A browser pathname.
 * @returns The canonical pathname.
 */
const normalizePathname = (pathname: string): string => {
  if (pathname === '/') {
    return pathname;
  }
  return pathname.replace(/\/+$/u, '');
};

/**
 * Finds the system destination that owns a pathname.
 *
 * Matching is segment-aware, so `/notes-archive` cannot claim to be `/notes`.
 * The longest destination path wins if a future registry contains nested
 * destinations.
 *
 * @param pathname - A browser pathname.
 * @returns The owning destination and its surface, or `null` for unknown routes.
 */
export const systemLocationAt = (pathname: string): SystemLocation | null => {
  const normalized = normalizePathname(pathname);
  const destination = [...SYSTEM_DESTINATION_LIST]
    .sort((left, right) => right.path.length - left.path.length)
    .find(
      (candidate) =>
        normalized === candidate.path ||
        normalized.startsWith(`${candidate.path}/`),
    );
  if (destination === undefined) {
    return null;
  }
  const isRoot = normalized === destination.path;
  return {
    destination,
    isRoot,
    surface: isRoot ? destination.surface : destination.descendantSurface,
  };
};

/**
 * Whether a destination owns the current address.
 *
 * @param destinationId - The destination to test.
 * @param pathname - A browser pathname.
 * @returns `true` when the address belongs to that destination.
 */
export const isSystemDestinationCurrent = (
  destinationId: string,
  pathname: string,
): boolean => systemLocationAt(pathname)?.destination.id === destinationId;

/**
 * The child route pattern for one destination.
 *
 * React Router's nested route table takes paths without a leading slash.
 *
 * @param destination - A registered destination.
 * @returns The route pattern relative to the application layout.
 */
export const systemRoutePath = (destination: SystemDestination): string =>
  destination.path.slice(1);
