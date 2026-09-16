/**
 * What a plugin declares about itself (`ADR-0003`, `ADR-0192`).
 *
 * A plugin is a local command with a manifest beside it, not a module loaded
 * into the application. This file is the **contract**: the host reads manifests
 * with these words, and a plugin author writes them with these types. It lives
 * in a package so there is one definition — the host imports it, so a word added
 * here is a word the host knows, and a word the host refuses cannot be one this
 * file promises.
 */

/**
 * What a plugin may be allowed to do.
 *
 * Closed on purpose. `network` is in the list although a child process's sockets
 * are its own and no bridge can take them away: the entry exists so the user is
 * told before enabling one, and so a future host that *can* enforce it (a
 * container, a WASM sandbox) has a name to bind rather than a new vocabulary to
 * invent.
 */
export const PLUGIN_PERMISSIONS = [
  'workspace:read',
  'workspace:write',
  'journal:capture',
  /*
   * The machine's own record of a day (`ADR-0152`) is **not** workspace text:
   * it is what the shell watched, so it does not travel on `workspace:read` and
   * a plugin that wants it has to ask for it by name (`ADR-0244`).
   */
  'activity:read',
  'network',
] as const;

/** One permission. */
export type PluginPermission = (typeof PLUGIN_PERMISSIONS)[number];

/**
 * When a plugin asks to be woken (`ADR-0134`).
 *
 * Closed for the same reason the permissions are: a trigger this host cannot
 * honour is not a plugin it can run, and guessing what an unknown word meant
 * would be inventing an interface on somebody else's behalf.
 *
 * * `capture` — a new entry has landed in the journal, whatever surface wrote
 *   it. The plugin is handed that entry, and nothing else about the workspace.
 * * `command` — the plugin offers one command, and the command palette is where
 *   it appears. Running it is the user's act, exactly like pressing 运行 in the
 *   settings — the difference is where the button is.
 * * `schedule` — the plugin has a cadence (`day` or `week`, in `schedule`), and
 *   is woken when the application notices that cadence has come round again
 *   (`ADR-0136`). The check happens while the application is open: see that
 *   record for why there is no daemon.
 * * `transcribe` — the plugin can turn a recording into text (`ADR-0185`), and
 *   is asked to when the user presses 转文字 on one. It is handed the file's
 *   **path**, not its bytes: an engine is a program on this machine either way,
 *   and passing the audio through a pipe would be a copy of a large file for no
 *   reason.
 */
export const PLUGIN_TRIGGERS = ['capture', 'command', 'schedule', 'transcribe'] as const;

/** One way a plugin can be woken. */
export type PluginTrigger = (typeof PLUGIN_TRIGGERS)[number];

/**
 * How often a scheduled plugin asks to be woken (`ADR-0136`).
 *
 * Two periods and no clock. "每天一次" that drifts to 23:47 is not what anybody
 * means, so the unit is the **local day** — the same unit the journal uses
 * (`ADR-0007`) — and a week is seven of them. A plugin that needs a time of day
 * is asking for a notification, which is a different feature.
 */
export const PLUGIN_SCHEDULES = ['day', 'week'] as const;

/** One cadence. */
export type PluginSchedule = (typeof PLUGIN_SCHEDULES)[number];

/**
 * One file format a plugin reads (`ADR-0163`).
 *
 * The plugin says which extension it understands and what to call itself in the
 * import dialog. It is **not** a permission: the file is one the user chose for
 * this plugin in that dialog, so nothing is read out of the workspace
 * (`ADR-0125` §5.2's standing, where `config` already is).
 */
export interface PluginImport {
  /** Lowercase letters and digits, no dot: `csv`, `zotero`, `otl`. */
  readonly extension: string;
  /** What the dialog offers it as, in the user's words. */
  readonly name: string;
}

/**
 * The manifest file, as a plugin author writes it.
 *
 * Deliberately not the host's *parsed* shape: the host fills in defaults
 * (`args: []`, `triggers: []`, `schedule: null`) and refuses anything it cannot
 * read, so what a file may say and what a running plugin has are two different
 * things — and a type that pretended they were the same would make an author
 * write a file only the host could have written.
 *
 * `manifestVersion` is the shape of this file; `version` is the plugin's own.
 * Both are required, because a file that declares neither cannot be read.
 */
export interface PluginManifestFile {
  readonly manifestVersion: 1;
  /** Stable identifier; the folder name is expected to match. */
  readonly id: string;
  /** What the user sees in a list. */
  readonly name: string;
  /** The plugin's own version, which the user reads and nobody compares. */
  readonly version: string;
  /** One line, shown beside the permissions. */
  readonly description?: string;
  /** The program to run, looked up on `PATH`. */
  readonly command: string;
  /** Its arguments. */
  readonly args?: readonly string[];
  /** What it asks for; everything it does not ask for is refused. */
  readonly permissions?: readonly PluginPermission[];
  /** What wakes it, besides being run by hand. */
  readonly triggers?: readonly PluginTrigger[];
  /** Required with the `schedule` trigger, refused with `day`/`week` otherwise. */
  readonly schedule?: PluginSchedule;
  /**
   * The OrgDown versions it was written for (`ADR-0143`), in the shape npm
   * uses: `>=0.2`, `^1.0`, or absent for "any".
   */
  readonly engines?: { readonly orgdown?: string };
  /** Colours the export may be drawn in (`ADR-0160`); the renderer validates them. */
  readonly themes?: unknown;
  /** The file formats it reads (`ADR-0163`). */
  readonly imports?: readonly PluginImport[];
}
