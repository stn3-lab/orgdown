/**
 * The plugin routes (`ADR-0003`).
 *
 * Three verbs: what is installed, turn one on or off, and run one — by hand, or
 * by an event the application says happened (`ADR-0134`). All of them are
 * loopback-only by the same rule every other route follows (`ADR-0023`): a
 * plugin is a program on this machine, and there is no reason a network should
 * be able to start one.
 */

import {
  listPlugins,
  listUnreadablePlugins,
  PLUGINS_DIRECTORY,
  readEnabledPlugins,
  writeEnabledPlugins,
} from './registry.ts';
import { parsePluginConfig, writePluginConfig } from './config.ts';
import {
  runPlugin,
  type PluginCaptureEvent,
  type PluginFailure,
  type PluginResult,
} from './run.ts';
import { writeLastRun } from './schedule.ts';
import { runCaptureTriggers, runScheduleTriggers } from './trigger.ts';

/** What a route answers with. */
export interface HandlerResult {
  readonly status: number;
  readonly body: unknown;
}

/**
 * Takes one plugin off the list (`ADR-0125` §5.5).
 *
 * "Uninstall" here means **the enabled list**, not the folder: the program is
 * the user's file, in their workspace, and an application that deletes folders
 * is an application nobody should point at their notes. So this forgets the
 * name and says where the program still is; deleting it is the user's act, and
 * the settings say so.
 *
 * @param body - `{ id }` as the caller sent it.
 * @param workspace - Workspace root.
 * @returns The list as it stands afterwards, and where the program lives.
 */
export const handlePluginUninstall = async (
  body: { readonly id?: unknown },
  workspace: string | null,
): Promise<HandlerResult> => {
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (id === '') {
    return { status: 400, body: { error: 'id 要是一个插件 id。' } };
  }
  if (workspace === null) {
    return { status: 404, body: { error: '还没有打开工作区。' } };
  }

  const enabled = new Set(await readEnabledPlugins(workspace));
  const installed = (await listPlugins(workspace)).some((plugin) => plugin.id === id);
  /*
   * A name that is neither installed nor on the list is not a plugin this
   * workspace knows: answering "done" would be agreeing to a request about
   * something that does not exist. A name that *is* on the list but whose folder
   * was deleted by hand is exactly what this route is for, so it is removed.
   */
  if (!installed && !enabled.has(id)) {
    return { status: 404, body: { error: `没有叫「${id}」的插件。` } };
  }

  enabled.delete(id);
  await writeEnabledPlugins(workspace, [...enabled]);

  return {
    status: 200,
    body: {
      plugins: await listPlugins(workspace),
      unreadable: await listUnreadablePlugins(workspace),
      /*
       * Where the program is, in the words a person can act on. The row repeats
       * it, because "uninstalled" and "gone" are not the same thing and the
       * difference is the user's to decide.
       */
      folder: `${PLUGINS_DIRECTORY}/${id}`,
    },
  };
};

/**
 * Lists what is installed.
 *
 * @param workspace - Workspace root.
 * @returns The plugins, or an empty list when the workspace is not known yet.
 */
export const handlePluginList = async (workspace: string | null): Promise<HandlerResult> => ({
  status: 200,
  body: {
    plugins: await listPlugins(workspace),
    /*
     * A folder the host cannot read is said, not skipped (`ADR-0193`): the
     * settings list is where somebody who copied a plugin in looks, and an empty
     * list is not an answer to "why is it not there".
     */
    unreadable: await listUnreadablePlugins(workspace),
  },
});

/**
 * Turns one plugin on or off.
 *
 * Enabling is a decision about trust, and it is the user's: the manifest says
 * what a plugin asks for, this route is the only thing that changes the answer,
 * and the answer travels with the workspace (`ADR-0065`). Being enabled is
 * permission to be *asked* — a run still has to name the plugin and declare its
 * permissions (`ADR-0003`).
 *
 * @param body - `{ id, enabled }` as the caller sent it.
 * @param workspace - Workspace root.
 * @returns The list as it stands afterwards, or why nothing changed.
 */
export const handlePluginSetEnabled = async (
  body: { readonly id?: unknown; readonly enabled?: unknown },
  workspace: string | null,
): Promise<HandlerResult> => {
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (id === '' || typeof body.enabled !== 'boolean') {
    return { status: 400, body: { error: 'id 和 enabled 都要给。' } };
  }
  if (workspace === null) {
    return { status: 404, body: { error: '还没有打开工作区。' } };
  }

  /*
   * Only a plugin that is actually installed can be enabled: a list is not a
   * place to keep names of things that are not there, and a typo in a plugin id
   * would otherwise look like a plugin that does nothing.
   */
  const installed = await listPlugins(workspace);
  const wanted = installed.find((plugin) => plugin.id === id);
  if (wanted === undefined) {
    return { status: 404, body: { error: `没有安装叫「${id}」的插件。` } };
  }
  /*
   * Turning on a plugin that this version of OrgDown cannot run is refused with
   * the reason (`ADR-0143`). The switch is the user's decision about trust, and
   * flipping it would promise a plugin that will never be asked — the honest
   * answer is the sentence the row already shows. Turning one *off* still works:
   * a stale name in the list has to be removable.
   */
  if (body.enabled && !wanted.compatible) {
    return {
      status: 409,
      body: {
        error: `这个插件与现在的 OrgDown 不兼容，不能启用：${
          wanted.incompatibleReason ?? '它没有说它要哪个版本。'
        }`,
      },
    };
  }

  const enabled = new Set(await readEnabledPlugins(workspace));
  if (body.enabled) {
    enabled.add(id);
    /*
     * Enabling writes the schedule's baseline (`ADR-0136` §4): turning a plugin
     * on is permission to be asked, not a run — so the first scheduled turn is
     * the next due moment rather than the moment somebody flipped the switch.
     */
    const plugin = installed.find((one) => one.id === id);
    if (plugin?.schedule !== null && plugin?.schedule !== undefined) {
      await writeLastRun(workspace, id, new Date());
    }
  } else {
    enabled.delete(id);
  }
  await writeEnabledPlugins(workspace, [...enabled]);

  return {
    status: 200,
    body: { plugins: await listPlugins(workspace), unreadable: await listUnreadablePlugins(workspace) },
  };
};

/**
 * Whether a run failed because a permission was missing.
 * @param result - What running produced.
 * @returns `true` when the refusal names a permission.
 */
const isPermissionFailure = (
  result: PluginResult | PluginFailure,
): result is PluginFailure & { readonly missingPermission: string } =>
  'error' in result && result.missingPermission !== undefined;

/**
 * Runs one plugin.
 *
 * The status says whose problem it is: a missing permission is a refusal (403),
 * a plugin nobody installed or enabled is not found (404), and a plugin that
 * crashed or answered nonsense is the plugin's failure rather than the
 * caller's (502).
 *
 * @param body - `{ id, path? }` as the caller sent it.
 * @param workspace - Workspace root.
 * @param spawnImpl - Process seam, injected in tests.
 * @returns The result, or the refusal to report.
 */
export const handlePluginRun = async (
  body: { readonly id?: unknown; readonly path?: unknown },
  workspace: string | null,
  spawnImpl?: Parameters<typeof runPlugin>[0]['spawnImpl'],
): Promise<HandlerResult> => {
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (id === '') {
    return { status: 400, body: { error: 'id must be a plugin id.' } };
  }
  const path = typeof body.path === 'string' && body.path !== '' ? body.path : undefined;

  const result = await runPlugin({
    workspace,
    id,
    path,
    ...(spawnImpl === undefined ? {} : { spawnImpl }),
  });

  if ('error' in result) {
    if (isPermissionFailure(result)) {
      return {
        status: 403,
        body: { error: result.error, missingPermission: result.missingPermission },
      };
    }
    // Installed, read, and refused on purpose: the request conflicts with the
    // state of the thing it names (`ADR-0143`).
    if (result.incompatible === true) {
      return { status: 409, body: { error: result.error, incompatible: true } };
    }
    const notFound = result.error.includes('没有安装') || result.error.includes('还没有启用');
    return { status: notFound ? 404 : 502, body: { error: result.error } };
  }
  return { status: 200, body: result };
};

/**
 * Runs the plugins that asked to be woken by an event.
 *
 * A capture is not a plugin run: it is one entry the application has just
 * written, and the plugins that declared `capture` are what happens next. The
 * answer says what each of them produced, because *applying* it is the caller's
 * business — nothing here writes (`ADR-0036`).
 *
 * @param body - `{ event: 'capture', entry: { id, day, content } }`.
 * @param workspace - Workspace root.
 * @param spawnImpl - Process seam, injected in tests.
 * @returns One outcome per plugin that woke.
 */
export const handlePluginTrigger = async (
  body: {
    readonly event?: unknown;
    readonly entry?: { readonly id?: unknown; readonly day?: unknown; readonly content?: unknown };
  },
  workspace: string | null,
  spawnImpl?: Parameters<typeof runPlugin>[0]['spawnImpl'],
): Promise<HandlerResult> => {
  if (body.event === 'schedule') {
    /*
     * The caller only knows that it is worth asking — the application has no
     * business deciding whose day it is (`ADR-0136` §3). No workspace is no
     * plugins, the same quiet answer a capture gets.
     */
    const outcomes = await runScheduleTriggers({
      workspace,
      ...(spawnImpl === undefined ? {} : { spawnImpl }),
    });
    return { status: 200, body: { results: outcomes } };
  }

  if (body.event !== 'capture') {
    // One usable event so far, and saying so is better than silently doing
    // nothing: an unknown word here is a caller that has a different idea of
    // this interface than the host does.
    return { status: 400, body: { error: 'event must be "capture" or "schedule".' } };
  }

  const id = typeof body.entry?.id === 'string' ? body.entry.id.trim() : '';
  const content = typeof body.entry?.content === 'string' ? body.entry.content : '';
  if (id === '' || content.trim() === '') {
    return { status: 400, body: { error: 'entry needs an id and content.' } };
  }
  const capture: PluginCaptureEvent = {
    id,
    day: typeof body.entry?.day === 'string' ? body.entry.day.trim() : '',
    content,
  };

  /*
   * No workspace is not an error: the caller writes captures whether or not a
   * bridge has a folder configured, and a plugin that cannot be looked up is
   * simply no plugin. An empty list is the honest answer, and it keeps a capture
   * from printing an error on every entry a user writes.
   */
  const results = await runCaptureTriggers({
    workspace,
    capture,
    ...(spawnImpl === undefined ? {} : { spawnImpl }),
  });
  return { status: 200, body: { results } };
};

/**
 * Hands one file to a plugin that said it reads that format (`ADR-0163`).
 *
 * The file came from the user's own picker, so the input needs no permission —
 * nothing here reads the workspace — and what comes back is text the
 * **application** turns into a note after showing the plan (`ADR-0075`,
 * `ADR-0036`). The bytes travel base64, because the protocol is one JSON object
 * on stdin.
 *
 * @param body - `{ id, name, bytes }` as the caller sent it.
 * @param workspace - Workspace root.
 * @param spawnImpl - Process seam, injected in tests.
 * @returns The plugin's document and its report, or the refusal to show.
 */
export const handlePluginImport = async (
  body: { readonly id?: unknown; readonly name?: unknown; readonly bytes?: unknown },
  workspace: string | null,
  spawnImpl?: Parameters<typeof runPlugin>[0]['spawnImpl'],
): Promise<HandlerResult> => {
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (id === '' || name === '') {
    return { status: 400, body: { error: 'id 和 name 都要给。' } };
  }
  if (typeof body.bytes !== 'string' || body.bytes === '') {
    return { status: 400, body: { error: 'bytes 要是这个文件的内容（base64）。' } };
  }

  const result = await runPlugin({
    workspace,
    id,
    importFile: { name, bytes: new Uint8Array(Buffer.from(body.bytes, 'base64')) },
    trigger: 'import',
    ...(spawnImpl === undefined ? {} : { spawnImpl }),
  });

  if ('error' in result) {
    if (result.refusal === 'too-large') {
      return { status: 413, body: { error: result.error } };
    }
    if (result.refusal === 'undeclared-format') {
      return { status: 409, body: { error: result.error } };
    }
    if (isPermissionFailure(result)) {
      return {
        status: 403,
        body: { error: result.error, missingPermission: result.missingPermission },
      };
    }
    if (result.incompatible === true) {
      return { status: 409, body: { error: result.error, incompatible: true } };
    }
    const notFound = result.error.includes('没有安装') || result.error.includes('还没有启用');
    return { status: notFound ? 404 : 502, body: { error: result.error } };
  }
  return { status: 200, body: result };
};

/**
 * Writes one plugin's configuration (`F-DP-003` US3.4).
 *
 * The host stores what it is given and interprets nothing: keys belong to the
 * plugin, and a schema here would be the host inventing an interface on somebody
 * else's behalf (`ADR-0125` §5.2). What it does check is the shape a key/value
 * editor can show — one flat object of strings, numbers and booleans — and that
 * the plugin exists, so a typo cannot leave a folder nobody can explain.
 *
 * @param body - `{ id, config }` as the caller sent it.
 * @param workspace - Workspace root.
 * @returns The list as it stands afterwards, or why nothing was written.
 */
export const handlePluginSetConfig = async (
  body: { readonly id?: unknown; readonly config?: unknown },
  workspace: string | null,
): Promise<HandlerResult> => {
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (id === '') {
    return { status: 400, body: { error: 'id must be a plugin id.' } };
  }
  const config = parsePluginConfig(body.config);
  if (config === null) {
    return {
      status: 400,
      body: { error: 'config must be one flat object of strings, numbers and booleans.' },
    };
  }
  if (workspace === null) {
    return { status: 404, body: { error: '还没有打开工作区。' } };
  }

  const installed = await listPlugins(workspace);
  if (!installed.some((plugin) => plugin.id === id)) {
    return { status: 404, body: { error: `没有安装叫「${id}」的插件。` } };
  }

  await writePluginConfig(workspace, id, config);
  return {
    status: 200,
    body: { plugins: await listPlugins(workspace), unreadable: await listUnreadablePlugins(workspace) },
  };
};
