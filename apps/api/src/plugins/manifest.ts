/**
 * What a plugin declares about itself (`ADR-0003`).
 *
 * A plugin is a local command with a manifest beside it, not a module loaded
 * into the application: nothing here is code we execute in our own process, and
 * the manifest is the whole of what we promise to read. An unreadable manifest
 * is not half-read — a plugin whose `permissions` we cannot understand is not
 * run at all, because guessing what somebody's program is allowed to do is the
 * one mistake this file exists to prevent.
 */

import {
  PLUGIN_PERMISSIONS,
  PLUGIN_SCHEDULES,
  PLUGIN_TRIGGERS,
  type PluginImport,
  type PluginPermission,
  type PluginSchedule,
  type PluginTrigger,
} from '@orgdown/plugin-sdk';

/*
 * The contract itself lives in `@orgdown/plugin-sdk` (`ADR-0192`), because a
 * second copy of it is how the web application's trigger list fell one word
 * behind this host's for a release. What stays here is the **reading** — the
 * defaults and the refusals — because refusing is the host's job and nobody
 * else's.
 */
export {
  PLUGIN_PERMISSIONS,
  PLUGIN_SCHEDULES,
  PLUGIN_TRIGGERS,
  type PluginImport,
  type PluginPermission,
  type PluginSchedule,
  type PluginTrigger,
};

/** What a plugin says about itself. */
export interface PluginManifest {
  /** Stable identifier; the folder name is expected to match. */
  readonly id: string;
  /** What the user sees in a list. */
  readonly name: string;
  readonly version: string;
  /** One line, shown beside the permissions. */
  readonly description: string;
  /** The program to run. */
  readonly command: string;
  /** Its arguments. */
  readonly args: readonly string[];
  /** What it asks for; everything it does not ask for is refused. */
  readonly permissions: readonly PluginPermission[];
  /**
   * What wakes it, besides being run by hand.
   *
   * Absent means "nothing": a plugin that declares no trigger is one the user
   * runs from the settings, which is what every plugin was before this existed.
   */
  readonly triggers: readonly PluginTrigger[];
  /**
   * How often it asks to be woken, when it declared the `schedule` trigger.
   *
   * `null` for every plugin that did not — the two halves are validated
   * together, because either one alone is a manifest that contradicts itself.
   */
  readonly schedule: PluginSchedule | null;
  /**
   * The OrgDown versions it was written for, from `engines.orgdown` (`ADR-0143`).
   *
   * `null` means the plugin declares no requirement, which is every plugin
   * written before this field existed — and the only honest reading of a
   * manifest that says nothing is that it says nothing (`ADR-0003`'s example has
   * carried this key since the beginning; this is the version that reads it).
   */
  readonly engines: string | null;
  /**
   * Themes the plugin contributes to the export (`F-DP-003` US5, `ADR-0160`).
   *
   * The first **declarative** contribution in the plugin model: the manifest
   * carries data and the application renders it. Read here as raw data and
   * validated by the renderer's own reader (`parseContributedThemes`), because
   * what a theme *is* is the export package's question — a host that validated
   * colours would be a second opinion about a page nobody exports from here.
   *
   * Absent when the manifest says nothing about themes, like every other optional
   * key here: "this plugin contributes no theme" and "this manifest is from an
   * older version" are the same answer.
   */
  readonly themes?: unknown;
  /**
   * The file formats this plugin reads (`ADR-0163`).
   *
   * Absent means it reads none, which is every plugin written before this field
   * existed. An extension the **application** reads itself is not refused here —
   * that precedence is the import dialog's question, because the built-in
   * readers live in the application and the host has no business holding a
   * second copy of that list (`ADR-0002`).
   */
  readonly imports?: readonly PluginImport[];
}

/** Whether a value is a permission we understand. */
const isPermission = (value: unknown): value is PluginPermission =>
  typeof value === 'string' && (PLUGIN_PERMISSIONS as readonly string[]).includes(value);

/** Whether a value is a trigger we understand. */
const isTrigger = (value: unknown): value is PluginTrigger =>
  typeof value === 'string' && (PLUGIN_TRIGGERS as readonly string[]).includes(value);

/** Whether a value is a cadence we understand. */
const isSchedule = (value: unknown): value is PluginSchedule =>
  typeof value === 'string' && (PLUGIN_SCHEDULES as readonly string[]).includes(value);

/**
 * Reads a manifest, and says why when it cannot (`ADR-0192`).
 *
 * The reason is the whole point of this half: a folder in `.orgdown/plugins/`
 * that cannot be read is a plugin the user copied in and cannot find, and "it
 * did not load" is not something anybody can act on. The tool that checks a
 * plugin before installing it (`apps/api/src/plugins/cli.ts`) prints exactly
 * this sentence.
 *
 * @param raw - File contents.
 * @returns The manifest, or the reason it is not one.
 */
export const readPluginManifest = (raw: string): { manifest: PluginManifest } | { error: string } => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: '这不是一个 JSON 文件。' };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return { error: '一个清单要是一个 JSON 对象。' };
  }
  const record = parsed as Record<string, unknown>;
  /*
   * The manifest has two versions and they are different things: this one is the
   * shape of the manifest itself, and `version` is the plugin's own. A file that
   * declares neither is not something we can read.
   */
  if (record.manifestVersion !== 1) {
    return { error: '清单要有 "manifestVersion": 1。' };
  }

  const { id, name, version, description, command, args, permissions, triggers, schedule } = record;
  for (const [key, value] of [
    ['id', id],
    ['name', name],
    ['version', version],
    ['command', command],
  ] as const) {
    if (typeof value !== 'string' || value.trim() === '') {
      return { error: `清单缺了 ${key}（一个非空字符串）。` };
    }
  }

  const parsedArgs = Array.isArray(args) ? args : [];
  if (!parsedArgs.every((argument) => typeof argument === 'string')) {
    return { error: 'args 里有一项不是字符串。' };
  }

  const requested = Array.isArray(permissions) ? permissions : [];
  // An unknown permission is a refusal: a manifest written against a newer host
  // is a plugin asking for something we cannot reason about.
  if (!requested.every(isPermission)) {
    const unknown = requested.filter((name) => !isPermission(name));
    return { error: `permissions 里有这个版本不认识的名字：${unknown.join('、')}。` };
  }

  const wokenBy = Array.isArray(triggers) ? triggers : [];
  if (!wokenBy.every(isTrigger)) {
    const unknown = wokenBy.filter((name) => !isTrigger(name));
    return { error: `triggers 里有这个版本不认识的名字：${unknown.join('、')}。` };
  }
  /*
   * A capture trigger hands the plugin the entry it woke for, and an entry is
   * workspace text: a plugin that asks to be woken by a capture but not to read
   * is a manifest that contradicts itself, and the honest answer is to load
   * neither half. (The alternative — waking it with nothing to look at — is a
   * plugin that runs on every capture and can never do anything, which is worse
   * than a file that says so.)
   */
  if (wokenBy.includes('capture') && !requested.includes('workspace:read')) {
    return { error: '声明了 capture 就要同时声明 workspace:read：要叫醒你，却不给你看那条记录。' };
  }
  /*
   * The same rule for the transcriber port (`ADR-0185`): the host points the
   * plugin at one of the user's files, so the plugin has to have said it reads
   * the workspace. A manifest that asks to transcribe without it is asking for a
   * path it declared it has no business with.
   */
  if (wokenBy.includes('transcribe') && !requested.includes('workspace:read')) {
    return { error: '声明了 transcribe 就要同时声明 workspace:read：要转写的是一份工作区文件。' };
  }

  /*
   * The two halves of a schedule have to agree: asking to be woken on a
   * schedule without saying how often is nothing, and declaring a cadence
   * without asking to be woken is a line nobody reads (`ADR-0136` §2).
   */
  const cadence = schedule === undefined || schedule === null ? null : schedule;
  if (cadence !== null && !isSchedule(cadence)) {
    return { error: 'schedule 只能是 "day" 或 "week"。' };
  }
  if (wokenBy.includes('schedule') !== (cadence !== null)) {
    return { error: 'triggers 里的 schedule 与 schedule 要成对出现：只写一半的清单不成立。' };
  }

  /*
   * `engines` is a map with one key we know. A map that is not a map, or an
   * `orgdown` that is not a string, is a manifest we cannot read — the same
   * refusal an unknown permission gets, because a version requirement we
   * half-understand is a compatibility claim nobody can check (`ADR-0143`).
   * Whether the range *matches* is decided later, against a version the registry
   * knows and this parser does not.
   */
  const engines = readEngines(record.engines);
  if (engines === undefined) {
    return { error: 'engines.orgdown 要是一个版本范围字符串，例如 ">=0.2"。' };
  }

  /*
   * What the plugin reads, if it says so (`ADR-0163`). Absent and empty are the
   * same answer — a plugin that reads no formats is a plugin that is not an
   * importer — and anything malformed refuses the manifest, like every other
   * closed vocabulary here.
   */
  const imports = readImports(record.imports);
  if (imports === undefined) {
    return { error: 'imports 里的 extension 只能是小写字母数字、不带点，name 不能是空的。' };
  }

  return {
    manifest: {
      id: (id as string).trim(),
      name: (name as string).trim(),
      version: version as string,
      description: typeof description === 'string' ? description.trim() : '',
      command: (command as string).trim(),
      args: parsedArgs as readonly string[],
      permissions: requested as readonly PluginPermission[],
      triggers: wokenBy as readonly PluginTrigger[],
      schedule: cadence,
      engines,
      ...(record.themes === undefined ? {} : { themes: record.themes }),
      ...(imports.length === 0 ? {} : { imports }),
    },
  };
};

/**
 * Reads a manifest, or answers `null`.
 *
 * The narrow reading, for callers whose only question is "can this be used" —
 * the registry, which reports the plugins it can list. A caller that has
 * somebody to tell should use {@link readPluginManifest} and print the sentence.
 *
 * @param raw - File contents.
 * @returns The manifest, or `null`.
 */
export const parsePluginManifest = (raw: string): PluginManifest | null => {
  const read = readPluginManifest(raw);
  return 'manifest' in read ? read.manifest : null;
};

/** A format name this host can offer: letters and digits, no dot, no spaces. */
const EXTENSION_PATTERN = /^[a-z0-9]+$/u;

/**
 * Reads `imports` out of a manifest.
 *
 * @param raw - The value as it was parsed.
 * @returns The formats, `[]` when the manifest says nothing, or `undefined` when
 *   it says something we cannot read.
 */
const readImports = (raw: unknown): readonly PluginImport[] | undefined => {
  if (raw === undefined || raw === null) {
    return [];
  }
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const read: PluginImport[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      return undefined;
    }
    const { extension, name } = entry as Record<string, unknown>;
    if (
      typeof extension !== 'string' ||
      !EXTENSION_PATTERN.test(extension) ||
      typeof name !== 'string' ||
      name.trim() === ''
    ) {
      return undefined;
    }
    read.push({ extension, name: name.trim() });
  }
  return read;
};

/**
 * Reads `engines.orgdown` out of a manifest.
 *
 * @param raw - The `engines` value as it was parsed.
 * @returns The range, `null` when the manifest says nothing, or `undefined`
 *   when it says something we cannot read.
 */
const readEngines = (raw: unknown): string | null | undefined => {
  if (raw === undefined || raw === null) {
    return null;
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return undefined;
  }
  const wanted = (raw as Record<string, unknown>).orgdown;
  if (wanted === undefined) {
    return null;
  }
  return typeof wanted === 'string' && wanted.trim() !== '' ? wanted.trim() : undefined;
};
