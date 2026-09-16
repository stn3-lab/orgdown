/**
 * Waking the plugins that asked for an event (`ADR-0134`).
 *
 * The host had one way to run a plugin — somebody presses a button — and a
 * plugin could therefore never be part of a loop: "after I write something
 * down" and "every morning" had no way to be said. This is the first half of the
 * answer, and it is deliberately the whole of the host's part in it:
 *
 * * the **caller** decides when an event happened (the application knows a
 *   capture landed, because it is the thing that wrote it);
 * * the host decides **who to wake** — enabled plugins whose manifest declares
 *   that event — and runs them one at a time, exactly as a manual run does;
 * * nothing here writes. What comes back is a result per plugin, and applying a
 *   plugin's proposals is the caller's job through its own writers
 *   (`ADR-0036`).
 *
 * One plugin failing is not the others failing: each answers on its own, and a
 * plugin that crashed is reported by name beside the ones that worked.
 */

import type { SpawnLike } from '../agents/cli-runner.ts';
import { listPlugins } from './registry.ts';
import { isDue, writeLastRun } from './schedule.ts';
import { runPlugin, type PluginCaptureEvent, type PluginFailure, type PluginResult } from './run.ts';

/** One plugin's answer to an event, or why it had none. */
export interface PluginTriggerOutcome {
  readonly id: string;
  /** The name to report it by; the user enabled it under this one. */
  readonly name: string;
  /** What it produced, when it ran. */
  readonly result?: PluginResult;
  /** Why it did not, when it did not. */
  readonly error?: string;
}

/**
 * Runs every plugin that asked to be woken by a capture.
 *
 * Sequential rather than together: a capture is one small event, plugins are
 * separate programs with their own startup cost, and running a dozen of them at
 * once to save a few milliseconds is how a machine gets busy for no reason.
 *
 * @param request - The workspace, the entry, and how to start a process.
 * @returns One outcome per plugin, in the order the list is in.
 */
export const runCaptureTriggers = async ({
  workspace,
  capture,
  spawnImpl,
  timeoutMs,
}: {
  readonly workspace: string | null;
  readonly capture: PluginCaptureEvent;
  readonly spawnImpl?: SpawnLike | undefined;
  readonly timeoutMs?: number | undefined;
}): Promise<readonly PluginTriggerOutcome[]> => {
  const woken = (await listPlugins(workspace)).filter(
    (plugin) => plugin.enabled && plugin.triggers.includes('capture'),
  );

  const outcomes: PluginTriggerOutcome[] = [];
  for (const plugin of woken) {
    const answer = await runPlugin({
      workspace,
      id: plugin.id,
      capture,
      trigger: 'capture',
      ...(spawnImpl === undefined ? {} : { spawnImpl }),
      ...(timeoutMs === undefined ? {} : { timeoutMs }),
    });
    outcomes.push(outcomeOf(plugin.id, plugin.name, answer));
  }
  return outcomes;
};

/**
 * Runs the scheduled plugins whose cadence has come round again, one check at a
 * time.
 *
 * The **application** asks for this check (on start, when its window comes back,
 * and every few minutes while it is open) and the **host** decides who is due
 * (`ADR-0136` §1, §3): no daemon runs a plugin while nothing is open, and the
 * last-run marker is written where the plugin lives.
 *
 * Two things keep one day from becoming two runs. The marker is **claimed before
 * the run** (a failed run still counts as the turn — a plugin that crashes every
 * morning has had it, and retrying every five minutes would turn one broken
 * plugin into a machine that never settles), and the checks are **serialized**,
 * so a second caller cannot read "yesterday" while the first is still working.
 * Both were needed: the probe found two mounts of one window giving one plugin
 * two turns in the same day.
 *
 * @param request - The workspace, the moment to judge against, and how to start.
 * @returns One outcome per plugin that was woken, in the order the list is in.
 */
let checking: Promise<unknown> = Promise.resolve();

export const runScheduleTriggers = async (request: {
  readonly workspace: string | null;
  readonly now?: Date;
  readonly spawnImpl?: SpawnLike | undefined;
  readonly timeoutMs?: number | undefined;
}): Promise<readonly PluginTriggerOutcome[]> => {
  const run = checking.then(() => checkSchedule(request));
  // The chain keeps going even when a check throws: the next caller should not
  // inherit a broken link.
  checking = run.catch(() => undefined);
  return run;
};

/** One check, once the caller knows no other is in flight. */
const checkSchedule = async ({
  workspace,
  now = new Date(),
  spawnImpl,
  timeoutMs,
}: {
  readonly workspace: string | null;
  readonly now?: Date;
  readonly spawnImpl?: SpawnLike | undefined;
  readonly timeoutMs?: number | undefined;
}): Promise<readonly PluginTriggerOutcome[]> => {
  const outcomes: PluginTriggerOutcome[] = [];
  if (workspace === null) {
    return outcomes;
  }

  const due = (await listPlugins(workspace)).filter(
    (plugin) =>
      plugin.enabled &&
      plugin.schedule !== null &&
      isDue(plugin.schedule, plugin.lastRun, now),
  );

  for (const plugin of due) {
    /*
     * Claimed **before** the run, not after it: a marker written afterwards
     * leaves any second reader looking at "yesterday" while this one is still
     * working.
     */
    await writeLastRun(workspace, plugin.id, now);
    const answer = await runPlugin({
      workspace,
      id: plugin.id,
      trigger: 'schedule',
      ...(spawnImpl === undefined ? {} : { spawnImpl }),
      ...(timeoutMs === undefined ? {} : { timeoutMs }),
    });
    outcomes.push(outcomeOf(plugin.id, plugin.name, answer));
  }
  return outcomes;
};

/** Files one answer under the plugin it came from. */
const outcomeOf = (
  id: string,
  name: string,
  answer: PluginResult | PluginFailure,
): PluginTriggerOutcome =>
  'error' in answer ? { id, name, error: answer.error } : { id, name, result: answer };
