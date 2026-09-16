/**
 * Running one plugin (`ADR-0003`).
 *
 * One process, one JSON request on stdin, one JSON response on stdout, and a
 * timeout — the same shape a local agent has (`ADR-0008`), for the same reason:
 * the program belongs to the user, and the bridge's job is to be precise about
 * what it hands over.
 *
 * Three things this file refuses to do:
 *
 * * **hand over file text** to a plugin that did not declare `workspace:read`;
 * * **accept a write** from a plugin that did not declare `workspace:write`, or
 *   for a path that leaves the workspace;
 * * **write anything itself.** Writes and captures come back as proposals for the
 *   caller to apply through the application's own writers, so they land in the
 *   same undo history as every other edit (`ADR-0036`: the program writes, not
 *   the thing that proposed).
 */

import { spawn as nodeSpawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  PLUGIN_PROTOCOL_VERSION,
  type PluginAnswerCreate,
  type PluginAnswerKept,
  type PluginAnswerWrite,
  type PluginRequestActivity,
  type PluginRequest,
  type PluginRequestInput,
  type PluginTriggerSource,
} from '@orgdown/plugin-sdk';
import { KEPT_REASONS, type KeptReason } from '@orgdown/orgdown-import';
import { activityDayOf, activityFileOf, parseActivitySample } from '@orgdown/orgdown-core';
import type { SpawnLike } from '../agents/cli-runner.ts';
import { findPlugin, PLUGINS_DIRECTORY, type InstalledPlugin } from './registry.ts';

/** How long one plugin run may take. */
export const PLUGIN_TIMEOUT_MS = 30_000;

/**
 * The largest file an import hands over (`ADR-0163`).
 *
 * The same ceiling an attachment has, and stated rather than implied because the
 * bytes travel as base64 inside a JSON request: a reader that accepts a 200 MB
 * export would build a longer string than the machine has room for before the
 * plugin ever started. A file over it is refused with its own sentence, the way
 * a refused attachment is (`ADR-0145`).
 */
export const PLUGIN_IMPORT_LIMIT_BYTES = 25 * 1024 * 1024;

/**
 * The machine's record for the day a run happens on (`ADR-0244`).
 *
 * Read with the functions the shell writes it and the application reads it with
 * (`@orgdown/orgdown-core`), so a day names one file and a line this version
 * cannot read is skipped rather than fatal — a record somebody edited by hand
 * must not be the thing that stops a plugin from running.
 *
 * @param workspace - The workspace root.
 * @returns The local day and its samples, oldest first.
 */
const activityOf = async (workspace: string): Promise<PluginRequestActivity> => {
  const day = activityDayOf(new Date());
  const text = await readFile(join(workspace, activityFileOf(day)), 'utf8').catch(() => null);
  const samples = (text ?? '')
    .split('\n')
    .map((line) => parseActivitySample(line))
    .filter((sample) => sample !== null)
    .map((sample) => ({
      at: sample.at,
      app: sample.app,
      idle: sample.idle === true,
      withheld: sample.withheld === true,
    }));
  return { day, samples };
};

/**
 * Why a run is happening (`ADR-0136` §5).
 *
 * A plugin that answers a question when asked and does something else on its
 * daily turn needs to tell the occasions apart, and inferring it from which
 * fields happen to be present would be a rule nobody can read.
 */
export type PluginRunTrigger = PluginTriggerSource;

/** The entry a capture plugin was woken for (`ADR-0134`). */
export interface PluginCaptureEvent {
  /** The entry's id, which is also how it is addressed (`orgdown://journal/<id>`). */
  readonly id: string;
  /** Local day it landed in, `YYYY-MM-DD`. */
  readonly day: string;
  /** What was written. */
  readonly content: string;
}

/** A file a plugin asks to write, as it comes back. */
export type PluginWrite = PluginAnswerWrite;

/**
 * A **new** file a plugin asks for (`ADR-0140`).
 *
 * The difference from {@link PluginWrite} is the difference `ADR-0026` draws
 * everywhere else: adding something that is not there is an addition, and
 * changing something that is there is an edit that needs a person. So the
 * application writes a create directly (undoable, like any other new thing) and
 * only *reports* a write. Text only: bytes through a JSON pipe is its own
 * decision (a video is not a string).
 */
export type PluginCreate = PluginAnswerCreate;

/**
 * One thing an import could not read, as the plugin reports it (`ADR-0163`).
 *
 * The **same** closed vocabulary the built-in readers use, imported rather than
 * copied (`KEPT_REASONS` in `packages/orgdown-import`): the plan's sentence counts
 * a plugin's losses beside its own, so a second list here would be a second
 * answer to "what kinds of loss are there". A reason nobody knows is a refusal
 * rather than a shrug.
 */
export type PluginKeptReason = KeptReason;

/** One thing an import could not read. */
export type PluginKeptLine = PluginAnswerKept;

/** What running one plugin produced. */
export interface PluginResult {
  /** What the plugin said; the caller decides where it goes. */
  readonly text: string;
  /** Files it asked to change, already checked against its permissions. */
  readonly writes: readonly PluginWrite[];
  /** Journal entries it asked to append. */
  readonly captures: readonly string[];
  /** New workspace files it asked for, already checked against its permissions. */
  readonly creates: readonly PluginCreate[];
  /**
   * What an import could not read (`ADR-0163`).
   *
   * Empty for every occasion but an import, and empty then too when the plugin
   * got everything: the report is what makes a converter's silence honest.
   */
  readonly kept: readonly PluginKeptLine[];
}

/** Why a run did not happen, or did not finish. */
export interface PluginFailure {
  readonly error: string;
  /** The permission that was missing, when that is what went wrong. */
  readonly missingPermission?: string;
  /** Whether the plugin was refused for version compatibility (`ADR-0143`). */
  readonly incompatible?: boolean;
  /**
   * A refusal the caller can name without reading the sentence (`ADR-0163`).
   *
   * A file over the ceiling is not the plugin's failure and not the caller's
   * mistake — it is a decision this host makes — and a format the plugin never
   * declared is the request contradicting the manifest. Both want their own
   * status, and matching on prose to find them would be a rule written in
   * strings.
   */
  readonly refusal?: 'too-large' | 'undeclared-format';
}

/**
 * Whether a path stays inside the workspace.
 *
 * The same rule the share route follows: an absolute path, a backslash or a
 * `..` segment is not this workspace's file.
 *
 * @param path - Path a plugin named.
 * @returns `true` when it may be used.
 */
const isWorkspacePath = (path: string): boolean =>
  path !== '' &&
  !path.startsWith('/') &&
  !path.includes('\\') &&
  !path.includes('\0') &&
  path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');

/**
 * Collects a stream as it arrives.
 *
 * Listening from the start rather than reading after the process closes: a
 * child's output is emitted while it runs, and a reader attached once the
 * process has exited finds nothing there. Measured, not guessed — the first
 * version of this file read the stream on `close` and every plugin answered
 * with an empty string.
 *
 * @param stream - The stream, when the process has one.
 * @returns A function that answers with everything read so far.
 */
const collect = (stream: NodeJS.ReadableStream | null): (() => string) => {
  let text = '';
  stream?.on('data', (chunk: unknown) => {
    text += typeof chunk === 'string' ? chunk : String(chunk);
  });
  return () => text;
};

/**
 * Runs one plugin, over a file or over a capture.
 *
 * @param request - The workspace, the plugin, what it is being run for, and how
 *   to start it.
 * @returns What it produced, or why it did not.
 */
export const runPlugin = async ({
  workspace,
  id,
  path,
  capture,
  importFile,
  audio,
  trigger = 'manual',
  spawnImpl = nodeSpawn as unknown as SpawnLike,
  timeoutMs = PLUGIN_TIMEOUT_MS,
  onRequest,
}: {
  readonly workspace: string | null;
  readonly id: string;
  /** The workspace file the plugin is run over, when there is one. */
  readonly path?: string | undefined;
  /**
   * The entry a `capture` trigger woke it for (`ADR-0134`), when that is why it
   * is running.
   */
  readonly capture?: PluginCaptureEvent | undefined;
  /**
   * The file an import handed it (`ADR-0163`), when that is why it is running.
   *
   * The bytes rather than a path: a file the user chose in a picker is not in the
   * workspace, and writing the file into the workspace just to read it back would
   * be inventing a copy nobody asked for.
   */
  readonly importFile?: { readonly name: string; readonly bytes: Uint8Array } | undefined;
  /**
   * The recording a `transcribe` trigger handed it (`ADR-0185`), when that is
   * why it is running.
   *
   * **The path, not the bytes.** An engine is a program on this machine either
   * way, and a recording is the largest thing this workspace holds: copying one
   * through a pipe to hand it to the tool that is going to open it by path would
   * be a copy nobody asked for. The absolute path travels beside the
   * workspace-relative one because a plugin runs in **its own folder**, not in
   * the workspace (`ADR-0125` §2) — a relative path would name a file that is
   * not there.
   */
  readonly audio?:
    | { readonly path: string; readonly name: string; readonly absolute: string }
    | undefined;
  /** What woke it; `manual` when somebody pressed a button. */
  readonly trigger?: PluginRunTrigger | undefined;
  readonly spawnImpl?: SpawnLike;
  readonly timeoutMs?: number;
  /**
   * Called with the request this run is about to hand the plugin (`ADR-0248`).
   *
   * A seam rather than a feature: `spawnImpl` already lets a caller watch *what*
   * the application runs, and this is the same question about what it **says** —
   * which is what a plugin author needs in order to step through their own
   * program outside the application (`pnpm plugin:run --save-request`).
   */
  readonly onRequest?: ((request: PluginRequest) => void) | undefined;
  }): Promise<PluginResult | PluginFailure> => {
  const plugin = await findPlugin(workspace, id);
  if (workspace === null || plugin === null) {
    return { error: `没有安装叫「${id}」的插件。` };
  }
  /*
   * A plugin written for another version of this protocol is not run, and the
   * answer names both sides so the user knows which one to update
   * (`ADR-0143`). This is checked before `enabled` because a plugin whose
   * version does not match is reported as not enabled — saying "还没有启用"
   * would send somebody to a switch that is not the problem.
   */
  if (!plugin.compatible) {
    return {
      error: `插件「${plugin.name}」与这个版本的 OrgDown 不兼容：${
        plugin.incompatibleReason ?? '它没有说它要哪个版本。'
      }`,
      incompatible: true,
    };
  }
  if (!plugin.enabled) {
    // Enabled is permission to be asked; a disabled plugin is not asked.
    return { error: `插件「${plugin.name}」还没有启用。` };
  }
  if (plugin.configError !== undefined) {
    /*
     * A configuration that cannot be read is refused rather than replaced with
     * `{}`: a plugin told "nothing is configured" when the user configured
     * something behaves in a way nobody asked for, and a typo in a settings file
     * is exactly the kind of thing that must be said out loud.
     */
    return { error: `插件「${plugin.name}」的配置读不出来：${plugin.configError}` };
  }

  /**
   * What the plugin is shown.
   *
   * `config` is always here, and needs no permission: it is the user's answer to
   * this plugin's own questions, not workspace text (`ADR-0125` §5.2).
   */
  /*
   * Built as the contract's own shape (`ADR-0192`), so what this function hands
   * over and what a plugin author's editor believes they will receive are the
   * same type rather than two descriptions that happen to agree today.
   */
  const input: {
    -readonly [K in keyof PluginRequestInput]: PluginRequestInput[K];
  } = { config: plugin.config, trigger };
  if (path !== undefined) {
    if (!plugin.permissions.includes('workspace:read')) {
      return {
        error: `插件「${plugin.name}」没有声明 workspace:read，不能给它文件内容。`,
        missingPermission: 'workspace:read',
      };
    }
    if (!isWorkspacePath(path)) {
      return { error: '这个路径不在工作区里。' };
    }
    try {
      input.path = path;
      input.text = await readFile(join(workspace, path), 'utf8');
    } catch {
      return { error: `读不到 ${path}。` };
    }
  }

  if (capture !== undefined) {
    /*
     * An entry is workspace text, so it is handed over on the same permission a
     * file's contents are. The manifest rule in `parsePluginManifest` is what
     * makes this unreachable for a plugin nobody could run this way; it is
     * checked again here because this is the function that decides what a
     * process is shown.
     */
    if (!plugin.permissions.includes('workspace:read')) {
      return {
        error: `插件「${plugin.name}」没有声明 workspace:read，不能把这条记录给它。`,
        missingPermission: 'workspace:read',
      };
    }
    input.capture = { id: capture.id, day: capture.day, content: capture.content };
  }

  if (importFile !== undefined) {
    const extension = extensionOf(importFile.name);
    /*
     * Only a format the plugin said it reads. Without this the route would be
     * "run any program over any file", which is not what a manifest with
     * `imports` is asking for (`ADR-0163` §2).
     */
    if (!(plugin.imports ?? []).some((read) => read.extension === extension)) {
      return {
        error: `插件「${plugin.name}」没有声明要读 .${extension} 这种文件。`,
        refusal: 'undeclared-format',
      };
    }
    if (importFile.bytes.byteLength > PLUGIN_IMPORT_LIMIT_BYTES) {
      return {
        error: `没有把「${importFile.name}」交给插件：太大了（${formatMegabytes(
          importFile.bytes.byteLength,
        )}，上限 ${formatMegabytes(PLUGIN_IMPORT_LIMIT_BYTES)}）。`,
        refusal: 'too-large',
      };
    }
    input.import = {
      name: importFile.name,
      extension,
      bytes: Buffer.from(importFile.bytes).toString('base64'),
    };
  }

  if (audio !== undefined) {
    /*
     * One of the user's files is being pointed at, so the same permission a
     * file's contents need is what this needs (`ADR-0185`; the manifest rule
     * makes it unreachable for a plugin nobody could ask, and it is checked
     * again here because this is the function that decides what a process is
     * shown).
     */
    if (!plugin.permissions.includes('workspace:read')) {
      return {
        error: `插件「${plugin.name}」没有声明 workspace:read，不能把录音交给它。`,
        missingPermission: 'workspace:read',
      };
    }
    if (!isWorkspacePath(audio.path)) {
      return { error: '这个路径不在工作区里。' };
    }
    input.audio = { path: audio.path, name: audio.name, absolute: audio.absolute };
  }

  if (plugin.permissions.includes('activity:read')) {
    /*
     * The machine's own record (`ADR-0152`, `ADR-0244`). It is read here rather
     * than handed in by the caller because the *day* is this run's local day and
     * the format belongs to the workspace, not to whoever pressed 运行 — and the
     * three facts it publishes are the three the record is about (`ADR-0152`:
     * an identity, a moment, whether the machine was idle).
     *
     * No permission check can fail here the way the ones above can: a plugin
     * without the word is not handed the field at all, and a plugin with it is
     * handed an empty day rather than an error when nothing was recorded.
     */
    input.activity = await activityOf(workspace);
  }

  const child = spawnImpl(plugin.command, plugin.args, {
    cwd: join(workspace, PLUGINS_DIRECTORY, plugin.id),
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const readOut = collect(child.stdout);
  const readErr = collect(child.stderr);

  const answered = await new Promise<{
    readonly code: number | null;
    readonly out: string;
    readonly err: string;
  }>((resolve) => {
    let settled = false;
    const finish = (code: number | null): void => {
      if (!settled) {
        settled = true;
        resolve({ code, out: readOut(), err: readErr() });
      }
    };
    const timer = setTimeout(() => {
      child.kill();
      finish(null);
    }, timeoutMs);
    child.on('error', () => {
      clearTimeout(timer);
      finish(null);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      finish(code);
    });
    // A plugin that never reads stdin still gets the request written; a broken
    // pipe is the child's business, not a reason to fail the run.
    try {
      const request: PluginRequest = {
        version: PLUGIN_PROTOCOL_VERSION,
        plugin: plugin.id,
        input,
      };
      onRequest?.(request);
      child.stdin?.end(`${JSON.stringify(request)}\n`);
    } catch {
      // Ignored: the close or error handler reports the outcome.
    }
  });

  if (answered.code !== 0) {
    const first = answered.err.trim().split('\n')[0] ?? '';
    return {
      error: `插件「${plugin.name}」没有正常结束${first === '' ? '' : `：${first}`}`,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(answered.out.trim() === '' ? '{}' : answered.out.trim());
  } catch {
    return { error: `插件「${plugin.name}」的回答不是 JSON。` };
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return { error: `插件「${plugin.name}」的回答不是 JSON 对象。` };
  }

  const record = parsed as Record<string, unknown>;
  return {
    text: typeof record.text === 'string' ? record.text : '',
    ...checkWrites(record.writes, plugin),
    ...checkCaptures(record.captures, plugin),
    ...checkCreates(record.creates, plugin),
    ...checkKept(record.kept, plugin),
  };
};

/** A file's extension, lowercased, without the dot; `''` when it has none. */
export const extensionOf = (name: string): string => {
  const cut = name.lastIndexOf('.');
  return cut === -1 ? '' : name.slice(cut + 1).toLowerCase();
};

/** A byte count in whole megabytes, for a sentence a person reads. */
const formatMegabytes = (bytes: number): string =>
  `${Math.max(1, Math.round(bytes / (1024 * 1024)))} MB`;

/**
 * Validates the writes a plugin asked for.
 *
 * @param raw - What came back under `writes`.
 * @param plugin - The plugin, whose permissions decide whether any is allowed.
 * @returns The writes, or the failure to report instead.
 */
const checkWrites = (
  raw: unknown,
  plugin: InstalledPlugin,
): { readonly writes: readonly PluginWrite[] } | { readonly error: string; readonly missingPermission?: string } => {
  if (raw === undefined) {
    return { writes: [] };
  }
  if (!plugin.permissions.includes('workspace:write')) {
    return {
      error: `插件「${plugin.name}」没有声明 workspace:write，不能提改动。`,
      missingPermission: 'workspace:write',
    };
  }
  if (!Array.isArray(raw)) {
    return { error: `插件「${plugin.name}」的 writes 不是数组。` };
  }

  const writes: PluginWrite[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) {
      return { error: `插件「${plugin.name}」的 writes 里有一项不是对象。` };
    }
    const { path, content } = entry as Record<string, unknown>;
    if (typeof path !== 'string' || typeof content !== 'string') {
      return { error: `插件「${plugin.name}」的 writes 里有一项缺 path 或 content。` };
    }
    if (!isWorkspacePath(path)) {
      return { error: `插件「${plugin.name}」想写工作区之外的路径：${path}` };
    }
    writes.push({ path, content });
  }
  return { writes };
};

/**
 * Validates the journal captures a plugin asked for.
 *
 * @param raw - What came back under `captures`.
 * @param plugin - The plugin.
 * @returns The captures, or the failure to report.
 */
const checkCaptures = (
  raw: unknown,
  plugin: InstalledPlugin,
): { readonly captures: readonly string[] } | { readonly error: string; readonly missingPermission?: string } => {
  if (raw === undefined) {
    return { captures: [] };
  }
  if (!plugin.permissions.includes('journal:capture')) {
    return {
      error: `插件「${plugin.name}」没有声明 journal:capture，不能往日记里写。`,
      missingPermission: 'journal:capture',
    };
  }
  if (!Array.isArray(raw) || !raw.every((entry) => typeof entry === 'string' && entry.trim() !== '')) {
    return { error: `插件「${plugin.name}」的 captures 必须是若干非空文本。` };
  }
  return { captures: raw as readonly string[] };
};

/**
 * Validates the new files a plugin asked for.
 *
 * @param raw - What came back under `creates`.
 * @param plugin - The plugin.
 * @returns The files, or the failure to report.
 */
const checkCreates = (
  raw: unknown,
  plugin: InstalledPlugin,
):
  | { readonly creates: readonly PluginCreate[] }
  | { readonly error: string; readonly missingPermission?: string } => {
  if (raw === undefined) {
    return { creates: [] };
  }
  if (!plugin.permissions.includes('workspace:write')) {
    return {
      error: `插件「${plugin.name}」没有声明 workspace:write，不能提新文件。`,
      missingPermission: 'workspace:write',
    };
  }
  if (!Array.isArray(raw)) {
    return { error: `插件「${plugin.name}」的 creates 不是数组。` };
  }

  const creates: PluginCreate[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) {
      return { error: `插件「${plugin.name}」的 creates 里有一项不是对象。` };
    }
    const { path, text } = entry as Record<string, unknown>;
    if (typeof path !== 'string' || typeof text !== 'string') {
      return { error: `插件「${plugin.name}」的 creates 里有一项缺 path 或 text。` };
    }
    if (!isWorkspacePath(path)) {
      return { error: `插件「${plugin.name}」想在工作区之外新建文件：${path}` };
    }
    creates.push({ path, text });
  }
  return { creates };
};

/**
 * Validates the report an import sent back (`ADR-0163` §5).
 *
 * The vocabulary is closed for the reason the permissions are: a reason this
 * host cannot name is a kind of loss the plan cannot count, and counting it as
 * "something" would be inventing a word on the reader's behalf. A plugin that
 * reports nothing is fine — the report is the honest half of a converter, not a
 * required field.
 *
 * @param raw - What came back under `kept`.
 * @param plugin - The plugin, for the refusal's own sentence.
 * @returns The report, or the failure to report instead.
 */
const checkKept = (
  raw: unknown,
  plugin: InstalledPlugin,
): { readonly kept: readonly PluginKeptLine[] } | { readonly error: string } => {
  if (raw === undefined || raw === null) {
    return { kept: [] };
  }
  if (!Array.isArray(raw)) {
    return { error: `插件「${plugin.name}」的 kept 不是数组。` };
  }

  const kept: PluginKeptLine[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) {
      return { error: `插件「${plugin.name}」的 kept 里有一项不是对象。` };
    }
    const { reason, text } = entry as Record<string, unknown>;
    const known = KEPT_REASONS.find((one) => one === reason);
    if (typeof reason !== 'string' || known === undefined || typeof text !== 'string') {
      return {
        error: `插件「${plugin.name}」的 kept 里有一项说不清是什么：${String(reason)}。`,
      };
    }
    kept.push({ reason: known, text });
  }
  return { kept };
};
