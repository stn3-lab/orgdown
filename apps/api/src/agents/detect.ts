import { accessSync, constants, readdirSync, type Dirent } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import type { AgentDefinition } from './types.ts';

/** Extensions to try on platforms that append one to executables. */
const WINDOWS_EXTENSIONS = ['.cmd', '.exe', '.bat'] as const;

/**
 * Where version managers keep a Node install, and what to append to reach its
 * binaries.
 */
const NODE_INSTALL_ROOTS = [
  { root: ['.nvm', 'versions', 'node'], segments: ['bin'] },
  { root: ['.fnm', 'node-versions'], segments: ['installation', 'bin'] },
  { root: ['.local', 'share', 'fnm', 'node-versions'], segments: ['installation', 'bin'] },
  { root: ['.local', 'share', 'mise', 'installs', 'node'], segments: ['bin'] },
] as const;

/**
 * Lists the `bin` directories of every installed version under a toolchain
 * root.
 *
 * Best effort: a root that is not there contributes nothing, which is the
 * common case and not an error.
 *
 * @param home - Home directory the toolchains live in.
 * @returns Existing directories, in a stable order.
 */
const versionedNodeBinDirs = (home: string): readonly string[] => {
  const directories: string[] = [];

  for (const { root, segments } of NODE_INSTALL_ROOTS) {
    const installRoot = join(home, ...root);
    let entries: Dirent<string>[];
    try {
      entries = readdirSync(installRoot, { encoding: 'utf8', withFileTypes: true });
    } catch {
      continue;
    }

    for (const name of entries.map((entry) => entry.name).sort()) {
      directories.push(join(installRoot, name, ...segments));
    }
  }

  return directories;
};

/**
 * The `PATH` to search for an agent.
 *
 * An app is not a terminal: it inherits the minimal `PATH` the operating
 * system hands it, so an agent installed by `npm i -g`, nvm, fnm, Volta or
 * Homebrew resolves from the user's shell and not from here. The conventional
 * user-level prefixes are appended for that reason.
 *
 * @param env - Environment to read `PATH` and the npm prefix from.
 * @param home - Home directory the user-level prefixes hang off.
 * @param platform - Platform, because the system prefixes are not the same.
 * @returns A `PATH` string, deduplicated, with empty entries dropped.
 */
export const defaultSearchPath = (
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir(),
  platform: NodeJS.Platform = process.platform,
): string => {
  const npmPrefix = env.NPM_CONFIG_PREFIX?.trim() ?? env.npm_config_prefix?.trim() ?? '';

  const conventional = [
    /*
     * An explicit npm prefix outranks every conventional location: it is what
     * the user's npm is configured to use, while `~/.local/bin` is equally
     * likely to hold an install from a prefix they have since abandoned.
     */
    ...(npmPrefix === '' ? [] : [join(npmPrefix, 'bin')]),
    join(home, '.local', 'bin'),
    join(home, '.bun', 'bin'),
    join(home, '.volta', 'bin'),
    join(home, '.asdf', 'shims'),
    join(home, 'Library', 'pnpm'),
    join(home, '.npm-global', 'bin'),
    join(home, '.npm-packages', 'bin'),
    ...(platform === 'win32' ? [] : ['/opt/homebrew/bin', '/usr/local/bin']),
    ...versionedNodeBinDirs(home),
  ];

  const entries = [...(env.PATH ?? '').split(delimiter), ...conventional].filter(
    (entry) => entry !== '',
  );

  return [...new Set(entries)].join(delimiter);
};

/**
 * Finds an executable on `PATH`.
 *
 * A lookup rather than a spawn: probing a program by running it would be a
 * side effect we cannot predict, and asking whether an agent is available
 * should be cheap enough to answer on every page load.
 *
 * @param command - Executable name.
 * @param pathValue - `PATH` to search; defaults to the process's.
 * @param platform - Platform string, injectable for tests.
 * @returns The resolved path, or `null` when it is not installed.
 */
export const findExecutable = (
  command: string,
  pathValue: string = defaultSearchPath(),
  platform: NodeJS.Platform = process.platform,
): string | null => {
  const extensions = command.includes('.') || platform !== 'win32' ? [''] : WINDOWS_EXTENSIONS;

  for (const directory of pathValue.split(delimiter)) {
    if (directory === '') {
      continue;
    }
    for (const extension of extensions) {
      const candidate = join(directory, `${command}${extension}`);
      try {
        accessSync(candidate, constants.X_OK);
        return candidate;
      } catch {
        // Not here, or not executable; keep looking.
      }
    }
  }

  return null;
};

/**
 * Finds the executable for a definition, including its alternates.
 *
 * A fork that ships an argv-compatible CLI under a different name is found by
 * the same lookup as the original, so the rest of the bridge never has to know
 * which one this machine has.
 *
 * @param definition - Agent definition.
 * @param pathValue - `PATH` to search; defaults to the process's.
 * @param platform - Platform string, injectable for tests.
 * @returns The resolved path, or `null` when none of the names is installed.
 */
export const resolveAgentExecutable = (
  definition: AgentDefinition,
  pathValue?: string,
  platform: NodeJS.Platform = process.platform,
): string | null => {
  for (const command of [definition.command, ...(definition.fallbackCommands ?? [])]) {
    const resolved = findExecutable(command, pathValue, platform);
    if (resolved !== null) {
      return resolved;
    }
  }

  return null;
};

/** How {@link resolveDefaultAgent} is allowed to answer. */
export interface DefaultAgentOptions {
  /** `PATH` to search; defaults to the process's. */
  readonly pathValue?: string;
  /** Restrict the answer to these ids, when the caller supplies its own runners. */
  readonly candidates?: ReadonlySet<string>;
}

/**
 * Chooses the agent a request runs on when the caller does not name one.
 *
 * The configured default wins while it is installed. Otherwise the first
 * installed agent takes over: a user who has Claude Code but not Codex should
 * not have to learn about `ORGDOWN_DEFAULT_AGENT` before AI features work.
 *
 * @param definitions - Configured agents, in preference order.
 * @param requested - Configured default, used when nothing better is known.
 * @param options - Search and filter options.
 * @returns The id to use.
 */
export const resolveDefaultAgent = (
  definitions: readonly AgentDefinition[],
  requested: string,
  options: DefaultAgentOptions = {},
): string => {
  const installed = definitions.filter(
    (definition) =>
      (options.candidates === undefined || options.candidates.has(definition.id)) &&
      resolveAgentExecutable(definition, options.pathValue) !== null,
  );

  if (installed.some((definition) => definition.id === requested)) {
    return requested;
  }

  return installed[0]?.id ?? requested;
};
