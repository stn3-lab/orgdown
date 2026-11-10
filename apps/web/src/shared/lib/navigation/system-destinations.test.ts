import { describe, expect, it } from 'vitest';
import {
  PRIMARY_SYSTEM_DESTINATIONS,
  SYSTEM_DESTINATIONS,
  SYSTEM_DESTINATION_LIST,
  isSystemDestinationCurrent,
  systemLocationAt,
  systemRoutePath,
} from './system-destinations';

describe('system destinations', () => {
  it('keeps one primary order and one icon per destination', () => {
    expect(PRIMARY_SYSTEM_DESTINATIONS.map(({ id }) => id)).toEqual([
      'journal',
      'notes',
      'tasks',
    ]);
    expect(new Set(SYSTEM_DESTINATION_LIST.map(({ id }) => id)).size).toBe(
      SYSTEM_DESTINATION_LIST.length,
    );
    expect(SYSTEM_DESTINATIONS.notes.path).toBe('/notes');
  });

  it('resolves a destination root and its descendants without losing identity', () => {
    expect(systemLocationAt('/notes/')).toMatchObject({
      destination: { id: 'notes' },
      isRoot: true,
      surface: 'stage',
    });
    expect(systemLocationAt('/notes/reading')).toMatchObject({
      destination: { id: 'notes' },
      isRoot: false,
      surface: 'card',
    });
    expect(isSystemDestinationCurrent('notes', '/notes/reading')).toBe(true);
  });

  it('does not let a longer path masquerade as a destination', () => {
    expect(systemLocationAt('/notes-archive')).toBeNull();
    expect(systemLocationAt('/timeline/archive')).toMatchObject({
      destination: { id: 'journal' },
      isRoot: false,
    });
  });

  it('produces the nested route path from the registry', () => {
    expect(systemRoutePath(SYSTEM_DESTINATIONS.journal)).toBe('timeline');
    expect(systemRoutePath(SYSTEM_DESTINATIONS.notes)).toBe('notes');
  });
});
