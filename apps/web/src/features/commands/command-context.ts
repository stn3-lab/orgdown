import { createContext, useContext, useEffect, useRef } from 'react';
import type { Command } from './model/command';

/** Registry access shared with the tree. */
export interface CommandHost {
  /** Every registered command, in registration order. */
  readonly commands: readonly Command[];
  /**
   * Finds commands matching a query.
   * @param query - Free text; an empty query returns everything.
   */
  readonly find: (query: string) => readonly Command[];
  /**
   * Runs a command by id.
   * @param id - Command id.
   */
  readonly run: (id: string) => Promise<boolean>;
  /**
   * Opens the command palette.
   *
   * The window chrome and the palette's own command both need this, and neither
   * should have to know the palette command's id.
   */
  readonly openPalette: () => void;
  /**
   * Registers a command.
   * @param id - Command id.
   * @param resolve - Returns the current command.
   * @returns The unregister function.
   */
  readonly register: (id: string, resolve: () => Command) => () => void;
}

export const CommandContext = createContext<CommandHost | null>(null);

/**
 * Accesses the command host.
 * @returns The host.
 * @throws {Error} When used outside a `CommandProvider`.
 */
export const useCommandHost = (): CommandHost => {
  const host = useContext(CommandContext);
  if (host === null) {
    throw new Error('useCommandHost must be used inside a CommandProvider.');
  }
  return host;
};

/**
 * Registers a command for as long as the calling component is mounted.
 *
 * The registry holds a getter rather than the command itself, so a component
 * may close over fresh state without re-registering on every render — only the
 * id has to stay stable.
 *
 * @param command - The command to register.
 */
export const useCommand = (command: Command): void => {
  const { register } = useCommandHost();
  const latest = useRef(command);

  useEffect(() => {
    latest.current = command;
  });

  useEffect(() => register(command.id, () => latest.current), [register, command.id]);
};

/**
 * Registers a list whose length is not fixed, such as open-document commands.
 *
 * Hooks cannot be called in a loop over live data, so the list is registered in
 * one effect keyed by its ids: names may be added or removed between renders,
 * and only the difference is registered or unregistered. Each id resolves
 * against the latest list, so a renamed document never runs the previous closure.
 *
 * @param commands - The commands to keep registered while the list matches.
 */
export const useCommands = (commands: readonly Command[]): void => {
  const { register } = useCommandHost();
  const latest = useRef(commands);
  const ids = commands.map((command) => command.id).join('\u0000');

  useEffect(() => {
    latest.current = commands;
  });

  useEffect(() => {
    const wanted = ids === '' ? [] : ids.split('\u0000');
    const unregisters = wanted.map((id) =>
      register(id, () => {
        const found = latest.current.find((command) => command.id === id);
        if (found === undefined) {
          throw new Error(`Command ${id} is no longer registered.`);
        }
        return found;
      }),
    );
    return () => {
      for (const unregister of unregisters) unregister();
    };
  }, [register, ids]);
};
